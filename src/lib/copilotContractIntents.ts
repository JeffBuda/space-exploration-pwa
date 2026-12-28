/**
 * Deterministic contract intent detection for the Ship Co-Pilot parser. Runs
 * before the general verb pipeline for clauses that name contracts (or a
 * delivery), because contract wording reuses market verbs ("buy contract 2",
 * "sell the iron contract") and list words the verb catalog has no entry for
 * ("list contracts", "show my contracts").
 *
 * Safety mirrors the session's speech-act policy: negated, conditional and
 * tentative clauses never yield a command; questions yield only the read-only
 * eligibility checks and lists. Targets resolve only inside the engine's
 * fog-filtered board or the player's active contracts, by display index,
 * destination (revealed systems only), passenger name, element, or contract id.
 */
import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { contractAuditFor } from './copilotAudit';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import { contractOrderLabel } from './contractView';
import { availableContracts } from './copilotContractBoard';
import { deliveryStatusOf } from './copilotContractPlanner';
import { parseContractQuery } from './copilotContractQuery';
import {
  ambiguousContractText,
  missingContractText,
  noMatchingContractText,
  resolveContractSelector,
  type SelectorResult,
} from './copilotContractSelector';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { planCopilotCommand } from './copilotPlanner';
import type {
  ContractCommand,
  ContractClarificationDraft,
  ParsedCopilotProposal,
} from './copilotTypes';

export type { ContractClarificationDraft };

/** The contract lists last shown in chat, for display-index resolution. */
export interface ContractListOrder {
  readonly availableIds: readonly string[];
  readonly activeIds: readonly string[];
  readonly lastKind: 'available' | 'active';
}

export type ContractDetection =
  | { readonly kind: 'command'; readonly command: ContractCommand; readonly note: string | null }
  | {
      readonly kind: 'failure';
      readonly error: string;
      readonly clarification?: ContractClarificationDraft;
    };

type Action = 'accept' | 'complete' | 'info' | 'list-available' | 'list-active';

const ACCEPT_WORDS: ReadonlySet<string> = new Set(['accept', 'buy', 'take', 'purchase']);
const COMPLETE_WORDS: ReadonlySet<string> = new Set([
  'complete',
  'deliver',
  'finish',
  'sell',
  'hand',
]);
const INFO_WORDS: ReadonlySet<string> = new Set([
  'inspect',
  'details',
  'detail',
  'about',
  'describe',
  'info',
  'information',
]);
const LIST_WORDS: ReadonlySet<string> = new Set([
  'list',
  'show',
  'search',
  'find',
  'sort',
  'order',
]);

function wordsOf(text: string): readonly string[] {
  return text
    .split(/[^a-z0-9#-]+/)
    .map((w) => w.replace(/^#+/, ''))
    .filter(Boolean);
}

function hasWord(words: readonly string[], set: ReadonlySet<string>): boolean {
  return words.some((word) => set.has(word));
}

function isContractClause(words: readonly string[]): boolean {
  const named = words.some((w) => w.startsWith('contract') || w === 'jobs' || w === 'job');
  return (
    named ||
    (words.includes('delivery') && (hasWord(words, COMPLETE_WORDS) || words.includes('turn')))
  );
}

function actionOf(words: readonly string[]): Action | null {
  const text = words.join(' ');
  if (words.includes('turn') && words.includes('in')) return 'complete';
  if (words.includes('sign') && words.includes('up')) return 'accept';
  if (hasWord(words, ACCEPT_WORDS)) return 'accept';
  if (hasWord(words, COMPLETE_WORDS)) return 'complete';
  if (words.includes('my') && words.some((w) => w.startsWith('contract'))) return 'list-active';
  if (/\bcontracts? (?:do i have|i have)\b/.test(text)) return 'list-active';
  if (words.includes('active') && words.some((w) => w.startsWith('contract'))) return 'list-active';
  if (hasWord(words, INFO_WORDS)) return 'info';
  if (hasWord(words, LIST_WORDS) || words.includes('available')) return 'list-available';
  const searchHints = new Set([
    'under',
    'within',
    'paying',
    'pays',
    'over',
    'afford',
    'deadline',
    'untimed',
    'epic',
    'local',
    'passenger',
    'passengers',
    'cargo',
    'hops',
    'hop',
    'sale',
  ]);
  if (hasWord(words, searchHints)) return 'list-available';
  if (words.some((w) => w.startsWith('contract'))) return 'info';
  return null;
}

function orderedByMemory(
  live: readonly ContractListing[],
  memoryIds: readonly string[]
): readonly ContractListing[] {
  if (memoryIds.length === 0) return live;
  const byId = new Map(live.map((contract) => [contract.id, contract]));
  const remembered = memoryIds.flatMap((id) => byId.get(id) ?? []);
  const fresh = live.filter((contract) => !memoryIds.includes(contract.id));
  return [...remembered, ...fresh];
}

function commandFor(
  action: Action,
  contract: ContractListing,
  source: 'available' | 'active',
  question: boolean
): ContractCommand {
  if (action === 'accept') {
    return question
      ? { kind: 'contract_accept_check', contractId: contract.id }
      : { kind: 'contract_accept', contractId: contract.id };
  }
  if (action === 'complete') {
    return question
      ? { kind: 'contract_complete_check', contractId: contract.id }
      : { kind: 'contract_complete', contractId: contract.id };
  }
  return { kind: 'contract_info', contractId: contract.id, source };
}

/** The one active contract ready here, or the failure that explains the rest. */
function bareComplete(state: GameState, question: boolean): ContractDetection {
  const ready = state.activeContracts.filter((c) => getDeliveryBlocker(state, c) === null);
  if (ready.length === 1) {
    return {
      kind: 'command',
      command: question
        ? { kind: 'contract_complete_check', contractId: ready[0].id }
        : { kind: 'contract_complete', contractId: ready[0].id },
      note: null,
    };
  }
  if (ready.length > 1) {
    return {
      kind: 'failure',
      error: ambiguousContractText(ready, state.activeContracts, state),
      clarification: { action: 'complete', ids: ready.map((c) => c.id) },
    };
  }
  if (state.activeContracts.length === 0) {
    return { kind: 'failure', error: 'You have no active contracts to turn in.' };
  }
  const lines = state.activeContracts.map(
    (contract, i) =>
      `#${i + 1} ${contractOrderLabel(contract)}: ${deliveryStatusOf(state, contract)}.`
  );
  return {
    kind: 'failure',
    error: `Nothing is ready to turn in here yet:\n${lines.join('\n')}`,
  };
}

function poolsFor(
  action: Action,
  words: readonly string[],
  state: GameState,
  order: ContractListOrder | null
): {
  readonly live: readonly ContractListing[];
  readonly display: readonly ContractListing[];
  readonly source: 'available' | 'active';
} {
  const wantsActive =
    action === 'complete' ||
    words.includes('my') ||
    words.includes('active') ||
    (action === 'info' && order?.lastKind === 'active');
  if (wantsActive) {
    return { live: state.activeContracts, display: state.activeContracts, source: 'active' };
  }
  const live = availableContracts(state);
  return {
    live,
    display: orderedByMemory(live, order?.availableIds ?? []),
    source: 'available',
  };
}

/**
 * Detect a contract command in one clause. `null` when the clause is not about
 * contracts, so the ordinary parser keeps ownership of everything else.
 */
/** Refusal for a clause StarBot must never execute, or null when it may proceed. */
function unsafeFailure(normalized: NormalizedInput): ContractDetection | null {
  switch (normalized.speechAct) {
    case 'NEGATED_COMMAND':
      return {
        kind: 'failure',
        error: "Okay — I won't do that. Tell me what you would like instead.",
      };
    case 'CONDITIONAL':
      return {
        kind: 'failure',
        error: `I can't act on '${normalized.conditionWord ?? 'if'}'. Tell me what you want, and I'll propose it first.`,
      };
    case 'SUGGESTION':
      return {
        kind: 'failure',
        error: "That sounds like a suggestion. Say the command directly and I'll propose it.",
      };
    case 'COMMAND':
    case 'QUESTION':
    case 'UNKNOWN':
      return null;
  }
}

type TargetAction = Extract<Action, 'accept' | 'complete' | 'info'>;

/** Inspect may name a contract in either pool; retry the other pool on a miss. */
function retryInfo(
  words: readonly string[],
  source: 'available' | 'active',
  state: GameState,
  question: boolean
): { readonly detection: ContractDetection } | { readonly result: SelectorResult } {
  const other =
    source === 'available'
      ? { live: state.activeContracts, source: 'active' as const }
      : { live: availableContracts(state), source: 'available' as const };
  const retry = resolveContractSelector(words, other.live, other.live, state);
  return retry.status === 'match'
    ? {
        detection: {
          kind: 'command',
          command: commandFor('info', retry.contract, other.source, question),
          note: null,
        },
      }
    : { result: retry };
}

/** Resolve an accept / complete / inspect clause against its contract pool. */
function targetedDetection(
  action: TargetAction,
  words: readonly string[],
  question: boolean,
  state: GameState,
  order: ContractListOrder | null
): ContractDetection {
  const bareDelivery =
    (action === 'complete' || action === 'info') &&
    !words.some((w) => /^\d+$/.test(w)) &&
    !words.some((w) => w.startsWith('contract'));
  if (action === 'complete' && bareDelivery) return bareComplete(state, question);
  const { live, display, source } = poolsFor(action, words, state, order);
  const namedDisplay = source === 'available' ? display : live;
  let result = resolveContractSelector(words, live, namedDisplay, state);
  if (result.status === 'none' && action === 'info') {
    const retried = retryInfo(words, source, state, question);
    if ('detection' in retried) return retried.detection;
    if (retried.result.status !== 'none') result = retried.result;
  }
  if (result.status === 'match') {
    return {
      kind: 'command',
      command: commandFor(action, result.contract, source, question),
      note: null,
    };
  }
  if (result.status === 'ambiguous') {
    return {
      kind: 'failure',
      error: ambiguousContractText(result.matches, live, state),
      clarification: { action, ids: result.matches.map((c) => c.id) },
    };
  }
  if (action === 'complete' && !words.includes('to') && !words.some((w) => /^\d+$/.test(w))) {
    return bareComplete(state, question);
  }
  const hasSelector = words.some((w) => /^\d+$/.test(w)) || words.length > 3;
  return {
    kind: 'failure',
    error:
      hasSelector && action !== 'complete'
        ? noMatchingContractText(action)
        : missingContractText(action, display, state),
    clarification: hasSelector ? undefined : { action, ids: display.map((c) => c.id) },
  };
}

export function detectContractCommand(
  clause: string,
  state: GameState,
  order: ContractListOrder | null
): ContractDetection | null {
  const lowered = clause.toLowerCase();
  if (!lowered.includes('contract') && !lowered.includes('delivery')) return null;
  const normalized = normalizeCopilotInput(clause);
  const words = wordsOf(normalized.normalized);
  if (!isContractClause(words)) return null;
  const unsafe = unsafeFailure(normalized);
  if (unsafe) return unsafe;
  const question = normalized.speechAct === 'QUESTION';
  const action = actionOf(words);
  if (action === null) return null;
  if (action === 'list-available') {
    const { filter, sort } = parseContractQuery(words, state);
    const command: ContractCommand =
      sort === undefined
        ? { kind: 'contracts_available', filter }
        : { kind: 'contracts_available', filter, sort };
    return { kind: 'command', command, note: null };
  }
  if (action === 'list-active') {
    return { kind: 'command', command: { kind: 'contracts_active' }, note: null };
  }
  return targetedDetection(action, words, question, state, order);
}

/** Passenger titles ("Dr. Aris Thorne") must not read as sentence ends. */
export function protectContractTitles(input: string): string {
  return input.replace(/\b(Dr|Mr|Mrs|Ms|Miss|Prof)\.\s+/gi, '$1 ');
}

/** A contract clause as a parser proposal, planned against the live state. */
export function contractProposalFor(
  clause: string,
  state: GameState,
  order: ContractListOrder | null
): ParsedCopilotProposal | null {
  const detection = detectContractCommand(clause, state, order);
  if (detection === null) return null;
  const entities = extractCopilotEntities(clause, state).entities;
  if (detection.kind === 'failure') {
    return {
      command: null,
      clause: clause.trim(),
      summary: '',
      rejection: detection.error,
      note: null,
      entities,
      options: [],
      contractClarification: detection.clarification,
      audit: contractAuditFor(null),
    };
  }
  const plan = planCopilotCommand(detection.command, state);
  return {
    command: detection.command,
    clause: clause.trim(),
    summary: plan.summary,
    rejection: plan.blocked,
    note: detection.note,
    entities,
    options: [],
    audit: contractAuditFor(detection.command.kind),
  };
}
