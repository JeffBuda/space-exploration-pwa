/**
 * Compound Ship Co-Pilot requests: several clauses, an `if` condition, a spending
 * limit or an exclusion in one line. Each clause is read by the existing parser and
 * planners. Read-only clauses are answered at once. At most one change becomes a proposal
 * for the usual confirmation, and any clause that cannot be read blocks every proposal.
 * Returns null for a line that is not compound, so a single command keeps its path.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { type ConversationOption, isReferableType } from './copilotConversation';
import { type Clause, segmentRequest } from './copilotClauses';
import {
  isEnergyGated,
  isEnoughEnergyCondition,
  parseSpendLimit,
  spendLimitBreach,
} from './copilotConstraints';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { buyTotalCredits } from './copilotFlightPlanner';
import { runsWithoutConfirmation } from './copilotActionPolicy';
import { normalizeCopilotInput } from './copilotNormalization';
import { planCopilotCommand } from './copilotPlanner';
import { isAnswerableNow, isReadOnlyCommand } from './copilotReadOnly';
import type { CopilotCommand, CopilotReply } from './copilotTypes';
import { NOISE_TOKENS } from './copilotVocabulary';
import { parseCopilotCommand, type ParsedCopilotProposal } from './shipCopilotParser';

export type CompoundEntry =
  | { readonly kind: 'answer'; readonly command: CopilotCommand; readonly reply: CopilotReply }
  | { readonly kind: 'note'; readonly text: string }
  | {
      readonly kind: 'proposal';
      readonly command: CopilotCommand;
      readonly summary: string;
      readonly note: string | null;
      readonly maxCredits?: number;
    };

export interface CompoundPlan {
  /** What the transcript records as the reading of the player's line. */
  readonly interpretation: string;
  /** What the Co-Pilot says, in order. At most one entry is a proposal. */
  readonly entries: readonly CompoundEntry[];
  /** The choices of a name that matched several targets, for "the second one". */
  readonly options: readonly ConversationOption[];
}

interface Excluded {
  readonly id: string;
  readonly label: string;
}

/** A clause the parser turned into a command, with the condition that gates it. */
interface Action {
  readonly text: string;
  readonly condition: string | null;
  readonly command: CopilotCommand;
  readonly readOnly: boolean;
  readonly options: readonly ConversationOption[];
}

/** One clause after reading. Only `action`, `failed` and `refused` came from a command verb. */
type Item =
  | { readonly kind: 'noise' }
  | { readonly kind: 'unknown'; readonly text: string }
  | { readonly kind: 'refused'; readonly note: string }
  | {
      readonly kind: 'failed';
      readonly note: string;
      readonly options: readonly ConversationOption[];
    }
  | { readonly kind: 'limit'; readonly amount: number }
  | { readonly kind: 'exclusion'; readonly text: string; readonly targets: readonly Excluded[] }
  | { readonly kind: 'action'; readonly action: Action };

/** An action plus the targets the player asked to leave out of it. */
interface Pending {
  readonly action: Action;
  readonly excluded: Excluded[];
}

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/** "buy five recon probes" reads as "buy 5 recon probes", the only form the parser counts. */
function withDigits(text: string): string {
  return text.replace(/\b[a-z]+\b/g, (word) => lookup(NUMBER_WORDS, word)?.toString() ?? word);
}

function isNoise(text: string): boolean {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token !== '')
    .every((token) => NOISE_TOKENS.has(token));
}

function excludedTargets(text: string, state: GameState): Excluded[] {
  return extractCopilotEntities(text, state).entities.flatMap((entity) =>
    entity.canonicalId !== undefined && isReferableType(entity.type)
      ? [{ id: entity.canonicalId, label: entity.rawText }]
      : []
  );
}

/** Why the speech act of a clause keeps it from becoming a command, or null when it may. */
function refusalFor(
  text: string,
  proposal: ParsedCopilotProposal,
  state: GameState
): string | null {
  switch (normalizeCopilotInput(text).speechAct) {
    case 'NEGATED_COMMAND':
      return `Okay — I won't do “${text}”.`;
    case 'SUGGESTION':
      return `“${text}” sounds like a suggestion. Ask for it on its own.`;
    case 'CONDITIONAL':
      return `I can't act on “${text}” yet. Ask for it on its own.`;
    case 'QUESTION':
      return isAnswerableNow(proposal, state)
        ? null
        : `“${text}” can't be answered inside a longer line. Ask it on its own.`;
    case 'COMMAND':
    case 'UNKNOWN':
      return null;
  }
}

function readCommand(clause: Clause, text: string, state: GameState): Item {
  const proposal = parseCopilotCommand(text, state);
  if (proposal === null) return isNoise(text) ? { kind: 'noise' } : { kind: 'unknown', text };
  const refusal = refusalFor(text, proposal, state);
  if (refusal !== null) return { kind: 'refused', note: refusal };
  if (clause.condition !== null && !isEnoughEnergyCondition(clause.condition)) {
    return { kind: 'refused', note: unsupportedConditionNote(clause.condition) };
  }
  if (proposal.command === null) {
    return {
      kind: 'failed',
      note: proposal.rejection ?? 'I could not read that.',
      options: proposal.options,
    };
  }
  const readOnly = isReadOnlyCommand(proposal.command);
  if (clause.condition !== null && readOnly) {
    return {
      kind: 'refused',
      note: `A condition only gates a change. Ask for “${text}” on its own.`,
    };
  }
  return {
    kind: 'action',
    action: {
      text,
      condition: clause.condition,
      command: proposal.command,
      readOnly,
      options: proposal.options,
    },
  };
}

function readClause(clause: Clause, state: GameState): Item {
  const text = withDigits(clause.text);
  if (clause.link === 'exclude') {
    return { kind: 'exclusion', text, targets: excludedTargets(text, state) };
  }
  const amount = parseSpendLimit(text);
  if (amount !== null) return { kind: 'limit', amount };
  return readCommand(clause, text, state);
}

function isCommandItem(item: Item): boolean {
  return item.kind === 'action' || item.kind === 'failed' || item.kind === 'refused';
}

function targetOf(command: CopilotCommand): string | undefined {
  if ('systemId' in command) return command.systemId;
  if ('bodyId' in command) return command.bodyId;
  if ('symbol' in command) return command.symbol;
  return undefined;
}

function note(text: string): CompoundEntry {
  return { kind: 'note', text };
}

function answerOf(action: Action, state: GameState): CompoundEntry {
  const plan = planCopilotCommand(action.command, state);
  if (plan.blocked !== null) return note(plan.blocked);
  if (plan.actions.length > 0 || plan.effect !== null) {
    return note(`Ask for “${action.text}” on its own.`);
  }
  return { kind: 'answer', command: action.command, reply: plan.reply };
}

function unsupportedConditionNote(condition: string): string {
  return `I can't check “${condition}” yet. I can only check “if I have enough” Energy.`;
}

function conditionProblem(condition: string, command: CopilotCommand): string | null {
  if (!isEnoughEnergyCondition(condition)) return unsupportedConditionNote(condition);
  if (!isEnergyGated(command)) {
    return '“If I have enough” is checked only before a warp or a scan.';
  }
  return null;
}

/** The single change, checked against its exclusions, condition, spending limit and planner. */
function decideChange(pending: Pending, limit: number | null, state: GameState): CompoundEntry {
  const { action, excluded } = pending;
  const { command, condition } = action;
  const conflict = excluded.find((target) => target.id === targetOf(command));
  if (conflict) {
    return note(`You asked me to leave out “${conflict.label}”, but this change would use it.`);
  }
  const problem = condition === null ? null : conditionProblem(condition, command);
  if (problem !== null) return note(problem);
  const plan = planCopilotCommand(command, state);
  if (plan.blocked !== null) return note(`I can't propose this now. ${plan.blocked}`);
  if (runsWithoutConfirmation(command)) {
    return note(`“${action.text}” runs at once, so give it on its own.`);
  }
  if (limit !== null) {
    if (buyTotalCredits(command, state) === null) {
      return note('A spending limit only applies to a purchase in the same request.');
    }
    const breach = spendLimitBreach(command, limit, state);
    if (breach !== null) return note(`I can't propose this now. ${breach}`);
  }
  return {
    kind: 'proposal',
    command,
    summary: plan.summary,
    note: condition === null ? null : 'Your condition holds: you have enough Energy.',
    maxCredits: limit ?? undefined,
  };
}

function oneChangeAtATime(changes: readonly Pending[], state: GameState): CompoundEntry {
  const names = changes.map(({ action }) => planCopilotCommand(action.command, state).summary);
  return note(
    `I can propose one change at a time. Which should I do first: ${names.join(' or ')}?`
  );
}

/** Answers and notes in the order typed, then the one change, if any may be proposed. */
function decide(
  items: readonly Item[],
  state: GameState
): Pick<CompoundPlan, 'entries' | 'options'> {
  const entries: CompoundEntry[] = [];
  const changes: Pending[] = [];
  const limits: number[] = [];
  let options: readonly ConversationOption[] = [];
  let blocked = false;
  let last: Pending | null = null;

  for (const item of items) {
    if (item.kind === 'limit') {
      limits.push(item.amount);
    } else if (item.kind === 'unknown') {
      blocked = true;
      last = null;
      entries.push(note(`I didn't catch “${item.text}” as a command.`));
    } else if (item.kind === 'refused') {
      last = null;
      entries.push(note(item.note));
    } else if (item.kind === 'failed') {
      blocked = true;
      last = null;
      entries.push(note(item.note));
      options = options.length > 0 ? options : item.options;
    } else if (item.kind === 'exclusion') {
      if (item.targets.length === 0 || last === null) {
        blocked = true;
        entries.push(note(`I couldn't tell what to leave out of “${item.text}”.`));
      } else {
        last.excluded.push(...item.targets);
      }
    } else if (item.kind === 'action') {
      last = { action: item.action, excluded: [] };
      if (item.action.readOnly) entries.push(answerOf(item.action, state));
      else changes.push(last);
    }
  }

  entries.push(...outcomeOfChanges(changes, limits, blocked, state));
  return { entries, options };
}

/** What the changes and the spending limit come to. At most one change is ever proposed. */
function outcomeOfChanges(
  changes: readonly Pending[],
  limits: readonly number[],
  blocked: boolean,
  state: GameState
): CompoundEntry[] {
  const limit = limits.length > 0 ? limits[0] : null;
  if (limits.length > 1) return [note('I can apply one spending limit at a time.')];
  if (changes.length === 0) {
    return limit === null
      ? []
      : [note('A spending limit applies to a purchase in the same request.')];
  }
  if (changes.length > 1) return [oneChangeAtATime(changes, state)];
  if (blocked) {
    return [
      note(
        'I did not propose a change, because part of your request is unclear. Ask for that change on its own.'
      ),
    ];
  }
  return [decideChange(changes[0], limit, state)];
}

function clauseSummary(clauses: readonly Clause[]): string {
  return `compound: ${clauses.map((clause) => clause.text).join(' · ')}`;
}

/**
 * Two commands, or a rule only this planner applies (a condition, a limit, an exclusion, or a
 * clause it cannot read). A lone command with none of these keeps the single-command path.
 */
function needsCompoundReading(items: readonly Item[], clauses: readonly Clause[]): boolean {
  const commandCount = items.filter(isCommandItem).length;
  const ruleApplies = items.some(
    (item) => item.kind === 'limit' || item.kind === 'exclusion' || item.kind === 'unknown'
  );
  return commandCount >= 2 || ruleApplies || clauses.some((clause) => clause.condition !== null);
}

/**
 * Plan a compound line, or return null when it is a single command or not a command at all.
 * Pure: never touches `state`.
 */
export function planCompoundRequest(text: string, state: GameState): CompoundPlan | null {
  const segmentation = segmentRequest(text);
  const items = segmentation.clauses.map((clause) => readClause(clause, state));
  if (!items.some(isCommandItem)) return null;
  const interpretation = clauseSummary(segmentation.clauses);
  if (segmentation.unsupported !== null) {
    const reason = `I can't handle “${segmentation.unsupported}” yet. Ask for one thing at a time.`;
    return { interpretation, entries: [note(reason)], options: [] };
  }
  if (!needsCompoundReading(items, segmentation.clauses)) return null;
  return { interpretation, ...decide(items, state) };
}
