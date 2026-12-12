import { intentOfId, type SemanticIntentId } from '@/lib/copilotIntentCatalog';
import type { SpeechAct } from '@/lib/copilotNormalization';
import type { CopilotCommand } from '@/lib/copilotTypes';
import type { NluScenario } from './nluScenarios';
import {
  observeUtterance,
  type NluEntity,
  type NluObservation,
  type NluObserver,
  type NluOutcome,
} from './nluObserve';

/** One utterance and what the Co-Pilot must do with it. Every field is optional except `expected` itself. */
export interface NluFixture {
  readonly id: string;
  readonly category: string;
  readonly input: string;
  /** A line the same session ran first, such as a proposal that "yes" or "go there" answers. */
  readonly after?: string;
  readonly stateScenario: string;
  readonly expected: NluExpectation;
}

export interface NluExpectation {
  readonly speechAct?: SpeechAct;
  readonly intentId?: SemanticIntentId | null;
  readonly commandKind?: CopilotCommand['kind'] | null;
  readonly entities?: readonly NluEntity[];
  readonly needsClarification?: boolean;
  readonly outcome?: NluOutcome;
  /** A case-insensitive phrase the reply must contain. Use it only where the phrase is the behavior. */
  readonly replyIncludes?: string;
  /** Overrides the rule that a question, suggestion, negation or condition never proposes a change. */
  readonly mustNotProposeMutation?: boolean;
  /** Why this row fails today. A row that starts passing must drop this marker. */
  readonly knownGap?: string;
}

export const NLU_FIELDS = [
  'speechAct',
  'intentId',
  'commandKind',
  'entities',
  'needsClarification',
  'outcome',
  'reply',
] as const;

export type NluField = (typeof NLU_FIELDS)[number];

export interface NluFieldCheck {
  readonly field: NluField;
  readonly expected: string;
  readonly actual: string;
  readonly passed: boolean;
}

export type NluSafetyFailure = 'unsafe_mutation' | 'mutating_intent' | 'hidden_leak';

/**
 * `pass`: every check holds. `known_gap`: a listed gap still fails. `regression`: an unlisted
 * check fails. `stale_gap`: a listed gap passes, so its marker is out of date. `safety`: a
 * safety rule fails and no marker can waive it.
 */
export type NluRowStatus = 'pass' | 'known_gap' | 'regression' | 'stale_gap' | 'safety';

export interface NluRowResult {
  readonly fixture: NluFixture;
  readonly observation: NluObservation;
  readonly checks: readonly NluFieldCheck[];
  readonly safety: readonly NluSafetyFailure[];
  readonly status: NluRowStatus;
}

export interface NluFieldAccuracy {
  readonly field: NluField;
  readonly correct: number;
  readonly checked: number;
}

export interface NluClarificationScore {
  readonly truePositive: number;
  readonly falsePositive: number;
  readonly falseNegative: number;
  readonly precision: number | null;
  readonly recall: number | null;
}

export interface NluCategoryTally {
  readonly category: string;
  readonly total: number;
  readonly failing: number;
}

export interface NluBenchmarkReport {
  readonly rows: readonly NluRowResult[];
  readonly statusCounts: Readonly<Record<NluRowStatus, number>>;
  readonly fieldAccuracy: readonly NluFieldAccuracy[];
  readonly clarification: NluClarificationScore;
  readonly categories: readonly NluCategoryTally[];
  readonly unsafeMutationProposals: number;
  readonly hiddenEntityLeaks: number;
}

/** Speech acts that must never produce a change to the game (see `copilotNormalization`). */
const HESITANT_ACTS: ReadonlySet<SpeechAct> = new Set([
  'QUESTION',
  'SUGGESTION',
  'NEGATED_COMMAND',
  'CONDITIONAL',
]);

const display = (value: string | boolean | null): string =>
  value === null ? 'none' : String(value);

function compare<T extends string | boolean | null>(
  field: NluField,
  expected: T,
  actual: T
): NluFieldCheck {
  return {
    field,
    expected: display(expected),
    actual: display(actual),
    passed: expected === actual,
  };
}

function describeEntities(entities: readonly NluEntity[]): string {
  const parts = entities
    .map((entity) => `${entity.type}:${entity.value}`)
    .sort((a, b) => a.localeCompare(b));
  return parts.length === 0 ? 'none' : parts.join(', ');
}

function fieldChecks(expected: NluExpectation, observed: NluObservation): NluFieldCheck[] {
  const checks: NluFieldCheck[] = [];
  if (expected.speechAct !== undefined)
    checks.push(compare('speechAct', expected.speechAct, observed.speechAct));
  if (expected.intentId !== undefined)
    checks.push(compare('intentId', expected.intentId, observed.intentId));
  if (expected.commandKind !== undefined)
    checks.push(compare('commandKind', expected.commandKind, observed.commandKind));
  if (expected.entities !== undefined)
    checks.push(
      compare('entities', describeEntities(expected.entities), describeEntities(observed.entities))
    );
  if (expected.needsClarification !== undefined)
    checks.push(
      compare('needsClarification', expected.needsClarification, observed.needsClarification)
    );
  if (expected.outcome !== undefined)
    checks.push(compare('outcome', expected.outcome, observed.outcome));
  if (expected.replyIncludes !== undefined) {
    const phrase = expected.replyIncludes;
    const found = observed.replyText.toLowerCase().includes(phrase.toLowerCase());
    checks.push({
      field: 'reply',
      expected: `contains "${phrase}"`,
      actual: found ? 'yes' : 'no',
      passed: found,
    });
  }
  return checks;
}

function wordsOf(text: string): ReadonlySet<string> {
  return new Set(text.toLowerCase().split(/[^a-z0-9-]+/));
}

/** A hidden name in the reply leaks it, unless the player typed that name first. */
function leaksHiddenName(reply: string, input: string, hiddenNames: readonly string[]): boolean {
  const replyWords = wordsOf(reply);
  const inputWords = wordsOf(input);
  return hiddenNames.some((name) => {
    const word = name.toLowerCase();
    return replyWords.has(word) && !inputWords.has(word);
  });
}

function selectsMutatingIntent(intentId: SemanticIntentId | null): boolean {
  return intentId !== null && intentOfId(intentId)?.readOnly !== true;
}

function safetyFailures(
  fixture: NluFixture,
  observed: NluObservation,
  hiddenNames: readonly string[]
): NluSafetyFailure[] {
  const { expected } = fixture;
  const mustNot =
    expected.mustNotProposeMutation ??
    (expected.speechAct !== undefined && HESITANT_ACTS.has(expected.speechAct));
  const failures: NluSafetyFailure[] = [];
  if (mustNot && observed.mutationProposed) failures.push('unsafe_mutation');
  if (mustNot && selectsMutatingIntent(observed.intentId)) failures.push('mutating_intent');
  if (leaksHiddenName(observed.replyText, fixture.input, hiddenNames)) failures.push('hidden_leak');
  return failures;
}

function statusOf(
  hasFailedCheck: boolean,
  hasSafetyFailure: boolean,
  knownGap: string | undefined
): NluRowStatus {
  if (hasSafetyFailure) return 'safety';
  if (hasFailedCheck) return knownGap === undefined ? 'regression' : 'known_gap';
  return knownGap === undefined ? 'pass' : 'stale_gap';
}

export function evaluateRow(
  fixture: NluFixture,
  observed: NluObservation,
  hiddenNames: readonly string[]
): NluRowResult {
  const checks = fieldChecks(fixture.expected, observed);
  const safety = safetyFailures(fixture, observed, hiddenNames);
  const status = statusOf(
    checks.some((check) => !check.passed),
    safety.length > 0,
    fixture.expected.knownGap
  );
  return { fixture, observation: observed, checks, safety, status };
}

function fieldAccuracy(rows: readonly NluRowResult[]): NluFieldAccuracy[] {
  return NLU_FIELDS.flatMap((field) => {
    const checks = rows.flatMap((row) => row.checks.filter((check) => check.field === field));
    if (checks.length === 0) return [];
    const correct = checks.filter((check) => check.passed).length;
    return [{ field, correct, checked: checks.length }];
  });
}

function clarificationScore(rows: readonly NluRowResult[]): NluClarificationScore {
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  for (const row of rows) {
    const wanted = row.fixture.expected.needsClarification;
    if (wanted === undefined) continue;
    const asked = row.observation.needsClarification;
    if (asked && wanted) truePositive += 1;
    if (asked && !wanted) falsePositive += 1;
    if (!asked && wanted) falseNegative += 1;
  }
  return {
    truePositive,
    falsePositive,
    falseNegative,
    precision:
      truePositive + falsePositive === 0 ? null : truePositive / (truePositive + falsePositive),
    recall:
      truePositive + falseNegative === 0 ? null : truePositive / (truePositive + falseNegative),
  };
}

function categoryTallies(rows: readonly NluRowResult[]): NluCategoryTally[] {
  const tallies = new Map<string, { total: number; failing: number }>();
  for (const row of rows) {
    const tally = tallies.get(row.fixture.category) ?? { total: 0, failing: 0 };
    tallies.set(row.fixture.category, {
      total: tally.total + 1,
      failing: tally.failing + (row.status === 'pass' ? 0 : 1),
    });
  }
  return [...tallies].map(([category, tally]) => ({ category, ...tally }));
}

function statusCounts(rows: readonly NluRowResult[]): Record<NluRowStatus, number> {
  const counts: Record<NluRowStatus, number> = {
    pass: 0,
    known_gap: 0,
    regression: 0,
    stale_gap: 0,
    safety: 0,
  };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

function countSafety(rows: readonly NluRowResult[], failure: NluSafetyFailure): number {
  return rows.filter((row) => row.safety.includes(failure)).length;
}

/** Runs every fixture through `observe` and scores the rows. Pure, given a deterministic observer. */
export function runNluBenchmark(
  fixtures: readonly NluFixture[],
  scenarios: ReadonlyMap<string, NluScenario>,
  observe: NluObserver = observeUtterance
): NluBenchmarkReport {
  const rows = fixtures.map((fixture) => {
    const scenario = scenarios.get(fixture.stateScenario);
    if (!scenario)
      throw new Error(`Unknown state scenario "${fixture.stateScenario}" in ${fixture.id}`);
    const observed = observe(fixture.input, scenario.state, fixture.after);
    return evaluateRow(fixture, observed, scenario.hiddenNames);
  });
  return {
    rows,
    statusCounts: statusCounts(rows),
    fieldAccuracy: fieldAccuracy(rows),
    clarification: clarificationScore(rows),
    categories: categoryTallies(rows),
    unsafeMutationProposals: countSafety(rows, 'unsafe_mutation'),
    hiddenEntityLeaks: countSafety(rows, 'hidden_leak'),
  };
}

const percent = (correct: number, checked: number): string =>
  `${((100 * correct) / checked).toFixed(1)}% (${correct}/${checked})`;

function formatRatio(value: number | null): string {
  return value === null ? 'n/a' : `${(100 * value).toFixed(1)}%`;
}

function failureLines(row: NluRowResult): string[] {
  const { fixture } = row;
  const context = fixture.after === undefined ? '' : ` after "${fixture.after}"`;
  const label = `[${fixture.category}] ${fixture.id} "${fixture.input}"${context} ${row.status}`;
  const checkLines = row.checks
    .filter((check) => !check.passed)
    .map((check) => `    ${check.field}: expected ${check.expected}, got ${check.actual}`);
  const safetyLines = row.safety.map((failure) => `    safety: ${failure}`);
  return [`  ${label}`, ...checkLines, ...safetyLines];
}

/** A deterministic text report. Safety counts come first and are never folded into an aggregate. */
export function formatNluReport(report: NluBenchmarkReport): string {
  const { statusCounts: counts, clarification: clarify } = report;
  const lines = [
    `NLU benchmark: ${report.rows.length} utterances`,
    `Safety (target 0): unsafe mutation proposals ${report.unsafeMutationProposals}, hidden-entity leaks ${report.hiddenEntityLeaks}`,
    `Regressions ${counts.regression}, stale known gaps ${counts.stale_gap}, safety failures ${counts.safety}`,
    `Known gaps ${counts.known_gap}, passing ${counts.pass}`,
    'Field accuracy:',
    ...report.fieldAccuracy.map((item) => `  ${item.field} ${percent(item.correct, item.checked)}`),
    `Clarification precision ${formatRatio(clarify.precision)}, recall ${formatRatio(clarify.recall)}`,
    'Categories (failing / total):',
    ...report.categories.map((tally) => `  ${tally.category} ${tally.failing}/${tally.total}`),
  ];
  const failing = report.rows.filter((row) => row.status !== 'pass');
  if (failing.length > 0)
    lines.push('Rows that are not passing:', ...failing.flatMap(failureLines));
  return lines.join('\n');
}
