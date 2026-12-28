/**
 * Deterministic bank-loan intent detection for the Ship Co-Pilot parser.
 * Runs before the general verb pipeline for clauses naming loans, because
 * loan wording reuses verbs the catalog owns ("take" also steers the ship)
 * and list words the verb scan has no entry for ("ls loans").
 *
 * Safety mirrors the contract detector: negated, conditional and tentative
 * clauses never yield a command; questions yield only the read-only report.
 * Indices are 1-based in `loans` reply order; a line that names none yields a
 * null index, which the planner answers with a question instead of a guess.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { loanAuditFor } from './copilotAudit';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { bindLoanCommand } from './copilotLoanPlanner';
import { planCopilotCommand } from './copilotPlanner';
import { parseSpokenNumber } from './copilotSpokenNumbers';
import type { LoanCommand, ParsedCopilotProposal } from './copilotTypes';

type LoanDetection =
  | { readonly kind: 'command'; readonly command: LoanCommand }
  | { readonly kind: 'failure'; readonly error: string };

const TAKE_WORDS: ReadonlySet<string> = new Set(['take', 'borrow']);
const PAYOFF_WORDS: ReadonlySet<string> = new Set(['payoff', 'repay']);

function wordsOf(text: string): readonly string[] {
  return text.split(/[^a-z0-9]+/).filter(Boolean);
}

function isLoanClause(words: readonly string[]): boolean {
  return (
    words.some((w) => w === 'loan' || w === 'loans' || w === 'debt') ||
    words.some((w) => PAYOFF_WORDS.has(w))
  );
}

/** Words that make a number an amount ("1000 credit loan", "24 hours") rather than a list position. */
const AMOUNT_UNITS: ReadonlySet<string> = new Set([
  'cr',
  'credit',
  'credits',
  'hour',
  'hours',
  'hr',
  'hrs',
  'h',
  'percent',
  'pct',
]);

/** The 1-based index a clause names (digits or a spoken number), or null when it names none. */
function indexOf(words: readonly string[]): number | null {
  for (let i = 0; i < words.length; i += 1) {
    if (AMOUNT_UNITS.has(words[i + 1] ?? '')) continue;
    if (/^\d+$/.test(words[i])) return Number.parseInt(words[i], 10);
    const spoken = parseSpokenNumber(words, i);
    if (spoken !== undefined) return spoken.value;
  }
  return null;
}

function unsafeFailure(normalized: NormalizedInput): LoanDetection | null {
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

/**
 * Detect a loan command in one clause. `null` when the clause is not about
 * loans, so the ordinary parser keeps ownership of everything else.
 */
export function detectLoanCommand(clause: string): LoanDetection | null {
  const lowered = clause.toLowerCase();
  if (!/\bloans?\b/.test(lowered) && !/\b(debt|payoff|repay)\b/.test(lowered)) return null;
  const normalized = normalizeCopilotInput(clause);
  const words = wordsOf(normalized.normalized);
  if (!isLoanClause(words)) return null;
  const unsafe = unsafeFailure(normalized);
  if (unsafe) return unsafe;
  if (normalized.speechAct === 'QUESTION') {
    return { kind: 'command', command: { kind: 'loans' } };
  }
  const payOff = words.some((w) => PAYOFF_WORDS.has(w)) || words.join(' ').includes('pay off');
  if (payOff) {
    if (words.includes('all')) {
      return { kind: 'command', command: { kind: 'loan_payoff', index: 'all' } };
    }
    return {
      kind: 'command',
      command: { kind: 'loan_payoff', index: indexOf(words) },
    };
  }
  if (words.some((w) => TAKE_WORDS.has(w))) {
    return {
      kind: 'command',
      command: { kind: 'loan_take', offerIndex: indexOf(words) },
    };
  }
  return { kind: 'command', command: { kind: 'loans' } };
}

/** A loan clause as a parser proposal, planned against the live state. */
export function loanProposalFor(clause: string, state: GameState): ParsedCopilotProposal | null {
  const detection = detectLoanCommand(clause);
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
      audit: loanAuditFor(null),
    };
  }
  const command = bindLoanCommand(detection.command, state);
  const plan = planCopilotCommand(command, state);
  return {
    command,
    clause: clause.trim(),
    summary: plan.summary,
    rejection: plan.blocked,
    note: null,
    entities,
    options: [],
    audit: loanAuditFor(detection.command.kind),
  };
}
