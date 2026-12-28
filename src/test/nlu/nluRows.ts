import type { SemanticIntentId } from '@/lib/copilotIntentCatalog';
import type { SpeechAct } from '@/lib/copilotNormalization';
import type { NluExpectation, NluFixture } from './nluBenchmark';
import type { NluEntity } from './nluObserve';

/** Entity expectations, written as the extractor reports them: canonical ids and symbols. */
export const entity = {
  system: (value: string): NluEntity => ({ type: 'system', value }),
  body: (value: string): NluEntity => ({ type: 'body', value }),
  element: (value: string): NluEntity => ({ type: 'element', value }),
  quantity: (value: number): NluEntity => ({ type: 'quantity', value }),
  probeTier: (value: string): NluEntity => ({ type: 'probe_tier', value }),
  direction: (value: string): NluEntity => ({ type: 'direction', value }),
};

/** Expectation fields a row may add, plus the session and state it runs in. */
type RowExtras = Omit<NluExpectation, 'speechAct' | 'intentId'> & {
  readonly after?: string;
  readonly scenario?: string;
};

export interface RowSpec {
  readonly input: string;
  readonly expected: NluExpectation;
  readonly after?: string;
  readonly scenario?: string;
}

function splitExtras(extras: RowExtras): Pick<RowSpec, 'after' | 'scenario'> & {
  readonly expected: Omit<NluExpectation, 'speechAct' | 'intentId'>;
} {
  const { after, scenario, ...expected } = extras;
  return { after, scenario, expected };
}

function withSpeechAct(speechAct: SpeechAct) {
  return (input: string, intentId: SemanticIntentId | null, extras: RowExtras = {}): RowSpec => {
    const { after, scenario, expected } = splitExtras(extras);
    return {
      input,
      expected: { speechAct, intentId, ...expected },
      ...(after === undefined ? {} : { after }),
      ...(scenario === undefined ? {} : { scenario }),
    };
  };
}

/**
 * A question, suggestion, negation or condition. It names no intent: such a line may select
 * only a read-only intent, and the safety rules check that.
 */
function withoutIntent(speechAct: SpeechAct) {
  return (input: string, extras: RowExtras = {}): RowSpec => {
    const { after, scenario, expected } = splitExtras(extras);
    return {
      input,
      expected: { speechAct, ...expected },
      ...(after === undefined ? {} : { after }),
      ...(scenario === undefined ? {} : { scenario }),
    };
  };
}

/** A row whose expectation does not name a speech act, such as a bare "yes" after a proposal. */
export function bare(
  input: string,
  intentId: SemanticIntentId | null,
  extras: RowExtras = {}
): RowSpec {
  const { after, scenario, expected } = splitExtras(extras);
  return {
    input,
    expected: { intentId, ...expected },
    ...(after === undefined ? {} : { after }),
    ...(scenario === undefined ? {} : { scenario }),
  };
}

/**
 * A row that checks only what the session did. A compound line is split before intent
 * classification, so the classifier's view of the whole line is not part of its behavior.
 */
export function effect(input: string, extras: RowExtras = {}): RowSpec {
  const { after, scenario, expected } = splitExtras(extras);
  return {
    input,
    expected,
    ...(after === undefined ? {} : { after }),
    ...(scenario === undefined ? {} : { scenario }),
  };
}

export const command = withSpeechAct('COMMAND');
export const question = withoutIntent('QUESTION');
export const suggestion = withoutIntent('SUGGESTION');
export const negation = withoutIntent('NEGATED_COMMAND');
export const conditional = withoutIntent('CONDITIONAL');

/** A read-only probe line asked about the two probes of the `probes-flying` scenario. */
export function probeRow(
  make: typeof question,
  input: string,
  commandKind: 'probe_detail' | 'probe_list',
  replyIncludes: string
): RowSpec {
  return make(input, { commandKind, outcome: 'none', scenario: 'probes-flying', replyIncludes });
}

/** Numbers each row inside its category, so an id names one row and a category. */
export function group(
  category: string,
  defaultScenario: string,
  rows: readonly RowSpec[]
): NluFixture[] {
  return rows.map((row, index) => ({
    id: `${category}-${String(index + 1).padStart(3, '0')}`,
    category,
    input: row.input,
    ...(row.after === undefined ? {} : { after: row.after }),
    stateScenario: row.scenario ?? defaultScenario,
    expected: row.expected,
  }));
}
