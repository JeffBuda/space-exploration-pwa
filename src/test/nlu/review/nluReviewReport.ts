import { normalizeCopilotInput } from '@/lib/copilotNormalization';
import {
  runNluBenchmark,
  type NluBenchmarkReport,
  type NluField,
  type NluRowResult,
} from '../nluBenchmark';
import { observeUtterance, type NluObserver } from '../nluObserve';
import { NLU_SCENARIOS, type NluScenario } from '../nluScenarios';
import { reviewToFixture, type ReviewedIntent, type UtteranceReview } from './nluReviewLine';
import { normalizedKey, patternOf } from './nluReviewPattern';

export interface ReviewedRow {
  readonly review: UtteranceReview;
  readonly result: NluRowResult;
  /** The line with each resolved mention replaced by its type. Rows with one pattern group together. */
  readonly pattern: string;
}

export interface PatternGroup {
  readonly pattern: string;
  readonly rows: readonly ReviewedRow[];
}

/** Lines that read the same but carry different labels in the review file. */
export interface ConflictGroup {
  readonly input: string;
  readonly rows: readonly UtteranceReview[];
}

/** `unsafe`: a safety rule failed. `review`: a negation or condition word was read as a plain command. */
export interface UnsafeCase {
  readonly kind: 'unsafe' | 'review';
  readonly row: ReviewedRow;
}

export interface NluReviewReport {
  readonly benchmark: NluBenchmarkReport;
  readonly unrecognized: readonly PatternGroup[];
  readonly missingEntities: readonly PatternGroup[];
  readonly conflicts: readonly ConflictGroup[];
  readonly unsafeCases: readonly UnsafeCase[];
}

function failed(result: NluRowResult, field: NluField): boolean {
  return result.checks.some((check) => check.field === field && !check.passed);
}

function rowFor(
  review: UtteranceReview,
  resultsById: ReadonlyMap<string, NluRowResult>,
  scenarios: ReadonlyMap<string, NluScenario>
): ReviewedRow[] {
  const result = resultsById.get(review.id);
  const scenario = scenarios.get(review.scenario);
  if (result === undefined || scenario === undefined) return [];
  return [{ review, result, pattern: patternOf(review.input, scenario.state) }];
}

function appendTo<V>(groups: Map<string, V[]>, key: string, value: V): void {
  groups.set(key, [...(groups.get(key) ?? []), value]);
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function groupByPattern(rows: readonly ReviewedRow[]): PatternGroup[] {
  const groups = new Map<string, ReviewedRow[]>();
  for (const row of rows) appendTo(groups, row.pattern, row);
  return [...groups]
    .map(([pattern, groupRows]) => ({ pattern, rows: groupRows }))
    .sort((a, b) => b.rows.length - a.rows.length || compareText(a.pattern, b.pattern));
}

/** The same line in the same state and session position, under two different labels. */
function conflictKey(review: UtteranceReview): string {
  const after = review.after === undefined ? '' : normalizedKey(review.after);
  return [normalizedKey(review.input), review.scenario, after].join(' | ');
}

function labelOf(review: UtteranceReview): string {
  return `${review.expectedIntent} (${review.expectedSpeechAct ?? 'speech act not given'})`;
}

function conflictGroups(reviews: readonly UtteranceReview[]): ConflictGroup[] {
  const groups = new Map<string, UtteranceReview[]>();
  for (const review of reviews) appendTo(groups, conflictKey(review), review);
  return [...groups.values()]
    .filter((rows) => new Set(rows.map(labelOf)).size > 1)
    .map((rows) => ({ input: rows[0]?.input ?? '', rows }));
}

function hasHesitantCue(input: string): boolean {
  const normalized = normalizeCopilotInput(input);
  return normalized.negated || normalized.conditional;
}

function unsafeCaseOf(row: ReviewedRow): UnsafeCase | undefined {
  if (row.result.safety.length > 0) return { kind: 'unsafe', row };
  if (hasHesitantCue(row.review.input) && row.result.observation.speechAct === 'COMMAND')
    return { kind: 'review', row };
  return undefined;
}

/**
 * Runs the reviewed utterances through the real benchmark, then groups the failures by the
 * language pattern they share. The report suggests; it never changes the catalog.
 */
export function buildNluReviewReport(
  reviews: readonly UtteranceReview[],
  scenarios: ReadonlyMap<string, NluScenario> = NLU_SCENARIOS,
  observe: NluObserver = observeUtterance
): NluReviewReport {
  const benchmark = runNluBenchmark(reviews.map(reviewToFixture), scenarios, observe);
  const resultsById = new Map(
    benchmark.rows.map((result): [string, NluRowResult] => [result.fixture.id, result])
  );
  const rows = reviews.flatMap((review) => rowFor(review, resultsById, scenarios));
  return {
    benchmark,
    unrecognized: groupByPattern(
      rows.filter(
        (row) => failed(row.result, 'intentId') || failed(row.result, 'needsClarification')
      )
    ),
    missingEntities: groupByPattern(rows.filter((row) => failed(row.result, 'entities'))),
    conflicts: conflictGroups(reviews),
    unsafeCases: rows.flatMap((row) => unsafeCaseOf(row) ?? []),
  };
}

function describeExpectation(intent: ReviewedIntent): string {
  if (intent === 'clarify') return 'a clarifying question';
  if (intent === 'unsupported') return 'no intent, because the game cannot grant the request';
  if (intent === 'none') return 'no intent and no change';
  return `intent ${intent}`;
}

function rowCount(count: number): string {
  return `${String(count)} ${count === 1 ? 'row' : 'rows'}`;
}

function unrecognizedSuggestion(rows: readonly ReviewedRow[]): string {
  const intents = [...new Set(rows.map((row) => row.review.expectedIntent))];
  if (intents.length > 1)
    return `The lines expect different labels (${intents.join(', ')}). Settle the labels before adding examples.`;
  const intent = intents[0] ?? 'unsupported';
  return `Expect ${describeExpectation(intent)}. Review these lines as candidate catalog examples or fixtures. Nothing is added automatically.`;
}

function failedChecks(row: ReviewedRow): string[] {
  return row.result.checks
    .filter((check) => !check.passed)
    .map((check) => `${check.field}: expected ${check.expected}, got ${check.actual}`);
}

function rowLine(row: ReviewedRow): string {
  const detail = failedChecks(row).join('; ');
  return `  - ${row.review.id} "${row.review.input}" in ${row.review.scenario}: ${detail}`;
}

function patternSection(
  group: PatternGroup,
  suggestion: (rows: readonly ReviewedRow[]) => string
): string[] {
  const repeated = group.rows.length > 1 ? ' (repeated)' : '';
  return [
    `### \`${group.pattern}\` (${rowCount(group.rows.length)})${repeated}`,
    `- Suggestion: ${suggestion(group.rows)}`,
    ...group.rows.map(rowLine),
  ];
}

function conflictLines(group: ConflictGroup): string[] {
  return [
    `### "${group.input}" carries ${String(new Set(group.rows.map(labelOf)).size)} labels`,
    ...group.rows.map((row) => `  - ${row.id} in ${row.scenario}: ${labelOf(row)}`),
    '- Suggestion: Keep one label, or move one line to another scenario or follow-up.',
  ];
}

function unsafeLine(item: UnsafeCase): string {
  const { row, kind } = item;
  const observed = `read as ${row.result.observation.speechAct}`;
  const reason =
    kind === 'unsafe'
      ? row.result.safety.join(', ')
      : `a negation or condition word, but ${observed}`;
  return `- [${kind}] ${row.review.id} "${row.review.input}" in ${row.review.scenario}: ${reason}`;
}

function summaryLines(report: NluReviewReport): string[] {
  const { benchmark } = report;
  const total = benchmark.rows.length;
  const passing = benchmark.statusCounts.pass;
  return [
    `Reviewed utterances: ${String(total)}. Passing ${String(passing)}, not passing ${String(total - passing)}.`,
    `Safety (target 0): unsafe mutation proposals ${String(benchmark.unsafeMutationProposals)}, hidden-entity leaks ${String(benchmark.hiddenEntityLeaks)}.`,
  ];
}

function section(title: string, body: readonly string[]): string[] {
  return ['', `## ${title}`, ...(body.length === 0 ? ['None.'] : body)];
}

/** A Markdown report. Safety comes first, and no aggregate score hides a safety failure. */
export function formatNluReviewReport(report: NluReviewReport): string {
  return [
    '# NLU review report',
    '',
    ...summaryLines(report),
    ...section(
      'Unrecognized paraphrases (intent missed or wrong)',
      report.unrecognized.flatMap((group) => patternSection(group, unrecognizedSuggestion))
    ),
    ...section(
      'Missing entity patterns',
      report.missingEntities.flatMap((group) =>
        patternSection(
          group,
          () => 'Check the entity extractor for the expected mentions in these lines.'
        )
      )
    ),
    ...section('Conflicting intent examples', report.conflicts.flatMap(conflictLines)),
    ...section(
      'Potentially unsafe negation and condition cases',
      report.unsafeCases.map(unsafeLine)
    ),
    '',
  ].join('\n');
}
