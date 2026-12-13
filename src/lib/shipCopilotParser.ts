/**
 * Zero-model, deterministic command parser for the Ship Co-Pilot chat.
 *
 * Free text goes through a fixed pipeline — no ML, no randomness, no state change:
 *   1. split into clauses on `. ! ? ;` and newlines
 *   2. a clause that opens with an onboarding question ("who are you", "how do I win",
 *      "where am I") is answered directly; otherwise the clause is tokenized
 *   3. strip greetings, polite filler and the articles `a` / `an` / `the`
 *   4. find the first command verb or alias (longest phrase wins) and take what follows as arguments
 *   5. fuzzy-match arguments, scoped strictly to what the player may know: revealed systems,
 *      the bodies of revealed systems (current system first), and the 118 Periodic Table elements
 *   6. resolve the command to a plan (summary, guard, engine actions) against the game state
 * A bigger command that changes the ship becomes a proposal the player must confirm before
 * anything runs; a routine one (see `copilotActionPolicy`) runs at once. Onboarding questions
 * are read-only and reply at once.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import {
  contractProposalFor,
  protectContractTitles,
  type ContractListOrder,
} from './copilotContractIntents';
import { helpCommandForTokens } from './copilotHelp';
import { miningPrompt } from './copilotMiningPrompt';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCommand, OnboardingCommand, ParsedCopilotProposal } from './copilotTypes';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { resolveInspectionQuestion } from './copilotInspectionParser';
import { resolveProbeQuestion } from './copilotProbeParser';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { matchExactCommand } from './copilotExactCommands';
import {
  classifyCopilotIntent,
  isHesitantSpeechAct,
  REFUSING_REASONS,
} from './copilotIntentClassifier';
import {
  normalizeCopilotInput,
  normalizeUnicodeDashes,
  stripPossessives,
} from './copilotNormalization';
import { parseSpokenNumber, quantityFromTokens } from './copilotSpokenNumbers';
import { optionsForMention, type ConversationOption } from './copilotConversation';
import {
  bodyCandidates,
  elementCandidates,
  listNames,
  systemCandidates,
  targetText,
} from './copilotTargetScope';
import { resolveBodyInfo, resolveNamedBody } from './copilotBodyResolution';
import {
  ELEMENT_LABELS,
  resolveTarget,
  SYSTEM_LABELS,
  type Failure,
  type Target,
} from './copilotTargetReply';
import {
  chooseVerb,
  selectedKindOf,
  verbHits,
  type VerbHit,
  type VerbKind,
} from './copilotVerbSelection';
import {
  CANCEL_WORDS,
  CONFIRM_WORDS,
  DIRECTION_WORDS,
  FILE_FLAGS,
  FILE_SAVE_WORDS,
  FILLER_PHRASES,
  MAX_TRADE_QUANTITY,
  NOISE_TOKENS,
  PROBE_TIERS,
  PROBE_WORDS,
  WAIT_UNIT_SECONDS,
} from './copilotVocabulary';

export type { ParsedCopilotProposal };

const SENTENCE_SPLIT = /[.!?;\n]+/;

const FILE_SAVE_REFUSAL = 'I can only save the chat log as a file. Say "save" to download it.';

// ── Tokenizing ───────────────────────────────────────────────────────────────

function stripPhrases(text: string): string {
  return FILLER_PHRASES.reduce(
    (current, phrase) => current.split(` ${phrase} `).join(' '),
    ` ${text} `
  );
}

/** Lower-case word tokens with filler, greetings and articles removed (hyphens are kept). */
function tokenize(clause: string): string[] {
  const text = stripPossessives(normalizeUnicodeDashes(clause).toLowerCase()).replace(
    /[“”"'`,:()]/g,
    ' '
  );
  return stripPhrases(text)
    .split(/\s+/)
    .filter((token) => token.length > 0 && token !== '-' && !NOISE_TOKENS.has(token));
}

// ── Argument resolution ──────────────────────────────────────────────────────

/** A resolved command, plus the auto-correction note when a typo was matched. */
interface Resolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
}

type Resolved = Resolution | Failure;

function resolveSystemCommand(
  kind: 'select' | 'deselect' | 'info',
  args: readonly string[],
  state: GameState,
  preferBody = false
): Resolved {
  const query = targetText(args);
  if (query === '') {
    if (kind === 'deselect') return { command: { kind: 'undo' }, note: null };
    if (kind === 'info')
      return { command: { kind, systemId: state.currentLocationId }, note: null };
    return { error: 'Which system? For example: "select <system>".' };
  }
  const body = kind === 'info' ? resolveBodyInfo(query, state) : null;
  if (body && preferBody) return body;
  const target = resolveTarget(query, systemCandidates(state), SYSTEM_LABELS);
  if (!('error' in target)) return { command: { kind, systemId: target.value }, note: target.note };
  return body ?? target;
}

/**
 * `orbit <body>`: the ship's own system is searched first, then the other revealed systems,
 * so an unrevealed body can never be matched. A body elsewhere is resolved and the flight
 * planner explains where it is.
 */
function resolveOrbit(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args);
  if (query === '') {
    const names = bodyCandidates([state.currentLocationId], state).map((c) => c.keys[1]);
    return { error: `Which body? Bodies here: ${listNames(names)}.` };
  }
  const named = resolveNamedBody(query, state);
  if (named.status === 'match')
    return { command: { kind: 'orbit', bodyId: named.bodyId }, note: named.note };
  if (named.status === 'ambiguous')
    return { error: named.error, ambiguity: { query: named.query, choices: named.choices } };
  return { error: named.missing };
}

function resolveElement(query: string): Target {
  if (query === '') return { error: 'Which element? Use a name or symbol, e.g. "iron" or "Fe".' };
  return resolveTarget(query, elementCandidates(), ELEMENT_LABELS);
}

function resolveMine(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args, true);
  if (query === '') return miningPrompt(state);
  const target = resolveElement(query);
  return 'error' in target
    ? target
    : { command: { kind: 'mine', symbol: target.value }, note: target.note };
}

/** "buy 2 recon probes": probes are bought like elements but resolve to a tier, not a symbol. */
function resolveProbePurchase(
  kind: 'buy' | 'sell',
  tierId: ProbeTierId | undefined,
  quantity: number
): Resolved {
  if (kind === 'sell') return { error: 'Probes cannot be sold back to the port.' };
  if (!tierId) return { error: 'Which probe? Recon or Survey, e.g. "buy 2 recon probes".' };
  return { command: { kind: 'buy_probe', tierId, quantity }, note: null };
}

function resolveTrade(kind: 'buy' | 'sell', args: readonly string[]): Resolved {
  const { quantity, rest: words } = quantityFromTokens(args);
  if (quantity < 1 || quantity > MAX_TRADE_QUANTITY) {
    return { error: `Quantity must be between 1 and ${MAX_TRADE_QUANTITY}.` };
  }
  const tierId = words.find((token) => PROBE_TIERS.has(token)) as ProbeTierId | undefined;
  if (tierId || words.some((token) => PROBE_WORDS.has(token))) {
    return resolveProbePurchase(kind, tierId, quantity);
  }
  const target = resolveElement(targetText(words, true));
  return 'error' in target
    ? target
    : { command: { kind, symbol: target.value, quantity }, note: target.note };
}

function resolveProbe(args: readonly string[]): Resolved {
  const tierId = args.find((token) => PROBE_TIERS.has(token)) as ProbeTierId | undefined;
  const direction = args
    .map((token) => lookup(DIRECTION_WORDS, token))
    .find((value): value is ProbeDirection => value !== undefined);
  if (!tierId || !direction) {
    return {
      error:
        'Say which probe and heading, e.g. "probe recon NE". Probes: recon, survey. Headings: N, NE, E, SE, S, SW, W, NW.',
    };
  }
  return { command: { kind: 'probe', tierId, direction }, note: null };
}

/** "wait 3 minutes": a bare number is seconds; a unit token (or `30s`/`3m`) scales it. */
function resolveWait(args: readonly string[]): Resolved {
  const at = args.findIndex((token) => /^\d+[sm]?$/.test(token));
  if (at >= 0) {
    const unit = lookup(WAIT_UNIT_SECONDS, args[at + 1] ?? '') ?? (args[at].endsWith('m') ? 60 : 1);
    const seconds = Number.parseInt(args[at], 10) * unit;
    return seconds > 0
      ? { command: { kind: 'wait', seconds }, note: null }
      : { error: 'How long should I wait? For example: "wait 30 seconds".' };
  }
  // Dictated duration: "wait two hundred seconds" reads as 200 seconds.
  for (let i = 0; i < args.length; i++) {
    const spoken = parseSpokenNumber(args, i);
    if (spoken === undefined) continue;
    const unit = lookup(WAIT_UNIT_SECONDS, args[i + spoken.length] ?? '') ?? 1;
    const seconds = spoken.value * unit;
    return seconds > 0
      ? { command: { kind: 'wait', seconds }, note: null }
      : { error: 'How long should I wait? For example: "wait 30 seconds".' };
  }
  return { command: { kind: 'wait' }, note: null };
}

function resolveCommand(
  kind: VerbKind,
  args: readonly string[],
  clauseTokens: readonly string[],
  state: GameState,
  preferBody = false
): Resolved {
  if (kind === 'select' || kind === 'deselect' || kind === 'info') {
    return resolveSystemCommand(kind, args, state, preferBody);
  }
  if (kind === 'orbit') return resolveOrbit(args, state);
  if (kind === 'mine') return resolveMine(args, state);
  if (kind === 'wait') return resolveWait(args);
  if (kind === 'buy' || kind === 'sell') return resolveTrade(kind, args);
  // "launch a recon probe east": the tier may come before the verb word `probe`.
  if (kind === 'probe') return resolveProbe(clauseTokens);
  if (kind === 'export') {
    const command = args.some((a) => FILE_FLAGS.has(a)) ? 'export_file' : 'export';
    return { command: { kind: command }, note: null };
  }
  if (kind === 'export_file') {
    return args.every((word) => FILE_SAVE_WORDS.has(word))
      ? { command: { kind }, note: null }
      : { error: FILE_SAVE_REFUSAL };
  }
  return { command: { kind } as CopilotCommand, note: null };
}

// ── Public API ───────────────────────────────────────────────────────────────

function failureOptions(clause: string, failure: Failure): readonly ConversationOption[] {
  if (failure.ambiguity) {
    return optionsForMention(clause, failure.ambiguity.query, failure.ambiguity.choices);
  }
  return failure.options ?? [];
}

/** The proposal for one resolved command, or for the reason it could not be resolved. */
function proposalFromResolution(
  clause: string,
  resolved: Resolved,
  state: GameState
): ParsedCopilotProposal {
  if ('error' in resolved) {
    return {
      command: null,
      clause,
      summary: '',
      rejection: resolved.error,
      note: null,
      entities: [],
      options: failureOptions(clause, resolved),
    };
  }
  const plan = planCopilotCommand(resolved.command, state);
  return {
    command: resolved.command,
    clause,
    summary: plan.summary,
    rejection: plan.blocked,
    note: resolved.note,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
  };
}

function buildProposal(
  clause: string,
  verb: VerbHit,
  tokens: readonly string[],
  state: GameState
): ParsedCopilotProposal {
  const args = tokens.slice(verb.index + verb.length);
  const resolved = resolveCommand(verb.kind, args, tokens, state, verb.preferBody);
  return proposalFromResolution(clause, resolved, state);
}

/** An onboarding question: read-only, so its plan is shown now and needs no confirmation. */
function onboardingProposal(
  clause: string,
  command: OnboardingCommand,
  state: GameState
): ParsedCopilotProposal {
  const plan = planCopilotCommand(command, state);
  return {
    command,
    clause,
    summary: plan.summary,
    rejection: null,
    note: null,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
  };
}

/** A non-executable reply: the clause is named, nothing is proposed. */
function refusalProposal(clause: string, reply: string, state: GameState): ParsedCopilotProposal {
  return {
    command: null,
    clause,
    summary: '',
    rejection: reply,
    note: null,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
  };
}

/** Classify one clause and build its proposal. `null` when the clause holds no usable verb. */
function parseClause(
  clause: string,
  state: GameState,
  order: ContractListOrder | null
): ParsedCopilotProposal | null {
  const contract = contractProposalFor(clause, state, order);
  if (contract) return contract;
  const tokens = tokenize(clause);
  const hits = verbHits(tokens);
  if (hits.length === 0) return null;
  const normalized = normalizeCopilotInput(clause);
  const extracted = extractCopilotEntities(normalized.normalized, state);
  const classification = classifyCopilotIntent(normalized, extracted, state);
  if (REFUSING_REASONS.has(classification.reason)) {
    return refusalProposal(clause.trim(), classification.clarification ?? '', state);
  }
  // A help ask names its topic after the verb ("help mining"); a negation on it is refused.
  const help = helpCommandForTokens(tokens);
  if (help !== null) {
    const act = normalized.speechAct;
    if (act === 'NEGATED_COMMAND' || act === 'SUGGESTION' || act === 'CONDITIONAL') {
      return refusalProposal(clause.trim(), 'Say "help" or "help <topic>" directly.', state);
    }
    return proposalFromResolution(clause.trim(), { command: help, note: null }, state);
  }
  const verb = chooseVerb(
    hits,
    selectedKindOf(classification),
    isHesitantSpeechAct(normalized.speechAct)
  );
  return verb ? buildProposal(clause.trim(), verb, tokens, state) : null;
}

/**
 * Parse free text into a confirmable proposal. A clause that is a whole-line command
 * (`copilotExactCommands`) is read first. Returns `null` when no clause holds a known command
 * verb or onboarding question. Pure: never touches `state`.
 */
export function parseCopilotCommand(
  input: string,
  state: GameState,
  contractOrder: ContractListOrder | null = null
): ParsedCopilotProposal | null {
  const titled = protectContractTitles(input);
  for (const typed of titled.split(SENTENCE_SPLIT)) {
    const exact = matchExactCommand(typed);
    if (exact?.kind === 'command') {
      return proposalFromResolution(typed.trim(), { command: exact.command, note: null }, state);
    }
    const clause = exact?.text ?? typed;
    const onboarding = detectOnboardingCommand(clause);
    if (onboarding) return onboardingProposal(clause.trim(), onboarding, state);
    const probeQuestion = resolveProbeQuestion(clause);
    if (probeQuestion) return proposalFromResolution(clause.trim(), probeQuestion, state);
    const inspection = resolveInspectionQuestion(clause, state);
    if (inspection) return proposalFromResolution(clause.trim(), inspection, state);
    const helpCommand = helpCommandForTokens(tokenize(clause));
    const helpAct = normalizeCopilotInput(clause).speechAct;
    if (helpCommand !== null && (helpAct === 'COMMAND' || helpAct === 'QUESTION')) {
      return proposalFromResolution(clause.trim(), { command: helpCommand, note: null }, state);
    }
    const contract = contractProposalFor(clause, state, contractOrder);
    if (contract) return contract;
    const proposal = parseClause(clause, state, contractOrder);
    if (proposal) return proposal;
  }
  return null;
}

/**
 * Read a reply to a pending proposal: `confirm` (yes / y / confirm / ok…),
 * `cancel` (no / n / cancel / abort…) or null when it is neither.
 */
export function parseConfirmation(input: string): 'confirm' | 'cancel' | null {
  const text = tokenize(input.replace(/[.!?;]+/g, ' ')).join(' ');
  if (CONFIRM_WORDS.has(text)) return 'confirm';
  if (CANCEL_WORDS.has(text)) return 'cancel';
  return null;
}
