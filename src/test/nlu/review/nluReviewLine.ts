import { lookup } from '@/lib/records';
import { intentOfId, type SemanticIntentId } from '@/lib/copilotIntentCatalog';
import type { EntityType } from '@/lib/copilotEntityExtractor';
import type { SpeechAct } from '@/lib/copilotNormalization';
import type { NluExpectation, NluFixture } from '../nluBenchmark';
import type { NluEntity } from '../nluObserve';
import { NLU_SCENARIOS } from '../nluScenarios';

/**
 * A catalog intent; `clarify` (a clarifying question); `unsupported` (a request the game cannot
 * grant, so no intent and no change); or `none` (a question, suggestion, negation or condition,
 * where only the speech-act and safety rules apply).
 */
export type ReviewedIntent = SemanticIntentId | 'clarify' | 'unsupported' | 'none';

/** One maintainer-written utterance. Field names match the JSONL file one line at a time. */
export interface UtteranceReview {
  readonly id: string;
  readonly input: string;
  readonly expectedIntent: ReviewedIntent;
  readonly expectedSpeechAct?: SpeechAct;
  readonly expectedEntities?: readonly NluEntity[];
  readonly scenario: string;
  /** A line the same session runs first, such as the proposal that "yes" answers. */
  readonly after?: string;
  readonly notes?: string;
}

export const DEFAULT_REVIEW_SCENARIO = 'hub-sol';

const FIELD_NAMES: ReadonlySet<string> = new Set<string>([
  'id',
  'input',
  'expectedIntent',
  'expectedSpeechAct',
  'expectedEntities',
  'scenario',
  'after',
  'notes',
]);

const SPEECH_ACTS = [
  'COMMAND',
  'QUESTION',
  'SUGGESTION',
  'NEGATED_COMMAND',
  'CONDITIONAL',
  'UNKNOWN',
] as const satisfies readonly SpeechAct[];

const ENTITY_TYPES = [
  'system',
  'body',
  'element',
  'quantity',
  'direction',
  'probe_tier',
] as const satisfies readonly EntityType[];

type Fields = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIntentId(value: string): value is SemanticIntentId {
  return intentOfId(value) !== undefined;
}

function isSpeechAct(value: string): value is SpeechAct {
  return SPEECH_ACTS.some((act) => act === value);
}

function isEntityType(value: string): value is EntityType {
  return ENTITY_TYPES.some((type) => type === value);
}

function reviewError(lineNumber: number, message: string): Error {
  return new Error(`NLU review line ${String(lineNumber)}: ${message}`);
}

function parseObject(line: string, lineNumber: number): Fields {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw reviewError(lineNumber, 'not valid JSON');
  }
  if (!isRecord(value)) throw reviewError(lineNumber, 'expected a JSON object');
  return value;
}

function rejectUnknownFields(fields: Fields, lineNumber: number): void {
  const unknown = Object.keys(fields).filter((name) => !FIELD_NAMES.has(name));
  if (unknown.length > 0) throw reviewError(lineNumber, `unknown field ${unknown.join(', ')}`);
}

function textField(fields: Fields, name: string, lineNumber: number): string | undefined {
  const value = lookup(fields, name);
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw reviewError(lineNumber, `"${name}" must be text`);
  return value;
}

function requiredText(fields: Fields, name: string, lineNumber: number): string {
  const value = textField(fields, name, lineNumber);
  if (value === undefined || value.trim() === '')
    throw reviewError(lineNumber, `"${name}" is required`);
  return value;
}

function reviewedIntent(value: string, lineNumber: number): ReviewedIntent {
  if (value === 'clarify' || value === 'unsupported' || value === 'none') return value;
  if (isIntentId(value)) return value;
  throw reviewError(lineNumber, `unknown intent "${value}"`);
}

function speechActField(fields: Fields, lineNumber: number): SpeechAct | undefined {
  const value = textField(fields, 'expectedSpeechAct', lineNumber);
  if (value === undefined) return undefined;
  if (isSpeechAct(value)) return value;
  throw reviewError(lineNumber, `unknown speech act "${value}"`);
}

function scenarioField(fields: Fields, lineNumber: number): string {
  const value = textField(fields, 'scenario', lineNumber) ?? DEFAULT_REVIEW_SCENARIO;
  if (NLU_SCENARIOS.has(value)) return value;
  throw reviewError(lineNumber, `unknown scenario "${value}"`);
}

function entityOf(item: unknown, lineNumber: number): NluEntity {
  if (!isRecord(item)) throw reviewError(lineNumber, 'each entity must be an object');
  const type = requiredText(item, 'type', lineNumber);
  const value = lookup(item, 'value');
  if (!isEntityType(type)) throw reviewError(lineNumber, `unknown entity type "${type}"`);
  if (typeof value !== 'string' && typeof value !== 'number')
    throw reviewError(lineNumber, 'entity "value" must be text or a number');
  return { type, value };
}

function entitiesField(fields: Fields, lineNumber: number): NluEntity[] | undefined {
  const value = lookup(fields, 'expectedEntities');
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw reviewError(lineNumber, '"expectedEntities" must be a list');
  return value.map((item: unknown) => entityOf(item, lineNumber));
}

function reviewFromFields(fields: Fields, lineNumber: number): UtteranceReview {
  const speechAct = speechActField(fields, lineNumber);
  const entities = entitiesField(fields, lineNumber);
  const after = textField(fields, 'after', lineNumber);
  const notes = textField(fields, 'notes', lineNumber);
  return {
    id: textField(fields, 'id', lineNumber) ?? `line-${String(lineNumber)}`,
    input: requiredText(fields, 'input', lineNumber),
    expectedIntent: reviewedIntent(requiredText(fields, 'expectedIntent', lineNumber), lineNumber),
    scenario: scenarioField(fields, lineNumber),
    ...(speechAct === undefined ? {} : { expectedSpeechAct: speechAct }),
    ...(entities === undefined ? {} : { expectedEntities: entities }),
    ...(after === undefined ? {} : { after }),
    ...(notes === undefined ? {} : { notes }),
  };
}

function parseReviewLine(line: string, lineNumber: number): UtteranceReview {
  const fields = parseObject(line, lineNumber);
  rejectUnknownFields(fields, lineNumber);
  return reviewFromFields(fields, lineNumber);
}

function assertUniqueIds(reviews: readonly UtteranceReview[]): void {
  const seen = new Set<string>();
  for (const review of reviews) {
    if (seen.has(review.id)) throw new Error(`NLU review id "${review.id}" appears twice`);
    seen.add(review.id);
  }
}

/**
 * Reads a JSONL review file: one utterance per non-blank line. A bad line fails the whole file,
 * with its line number, so a typo never silently drops a row from the report.
 */
export function parseReviewFile(text: string): UtteranceReview[] {
  const reviews = text
    .split(/\r?\n/)
    .flatMap((line, index) => (line.trim() === '' ? [] : [parseReviewLine(line, index + 1)]));
  if (reviews.length === 0) throw new Error('The NLU review file has no utterances');
  assertUniqueIds(reviews);
  return reviews;
}

function intentExpectation(intent: ReviewedIntent): NluExpectation {
  if (intent === 'clarify') return { needsClarification: true };
  if (intent === 'unsupported') return { intentId: null, outcome: 'none' };
  if (intent === 'none') return {};
  return { intentId: intent };
}

function expectationOf(review: UtteranceReview): NluExpectation {
  return {
    ...intentExpectation(review.expectedIntent),
    ...(review.expectedSpeechAct === undefined ? {} : { speechAct: review.expectedSpeechAct }),
    ...(review.expectedEntities === undefined ? {} : { entities: review.expectedEntities }),
  };
}

/** The same fixture shape the corpus uses, so the benchmark scores a reviewed row unchanged. */
export function reviewToFixture(review: UtteranceReview): NluFixture {
  return {
    id: review.id,
    category: 'reviewed',
    input: review.input,
    stateScenario: review.scenario,
    expected: expectationOf(review),
    ...(review.after === undefined ? {} : { after: review.after }),
  };
}
