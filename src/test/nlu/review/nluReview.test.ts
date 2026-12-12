import { describe, expect, it } from 'vitest';
import { lookup } from '@/lib/records';
import { buildCopilotState } from '../../copilotFixture';
import type { NluObservation } from '../nluObserve';
import { NLU_SCENARIOS } from '../nluScenarios';
import { parseReviewFile, reviewToFixture, type UtteranceReview } from './nluReviewLine';
import { normalizedKey, patternOf } from './nluReviewPattern';
import { buildNluReviewReport, formatNluReviewReport } from './nluReviewReport';

const SOL_STATE = buildCopilotState();

function review(overrides: Partial<UtteranceReview> = {}): UtteranceReview {
  return {
    id: 'r-1',
    input: 'take me to sol',
    expectedIntent: 'navigate_to',
    scenario: 'hub-sol',
    ...overrides,
  };
}

function observation(overrides: Partial<NluObservation> = {}): NluObservation {
  return {
    speechAct: 'COMMAND',
    intentId: null,
    commandKind: null,
    entities: [],
    needsClarification: false,
    outcome: 'none',
    mutationProposed: false,
    replyText: '',
    ...overrides,
  };
}

/** An observer that answers each known input from a table and gives every other input no intent. */
function observerFrom(table: Readonly<Record<string, NluObservation>>) {
  return (input: string): NluObservation => lookup(table, input) ?? observation();
}

describe('NLU review file', () => {
  it('reads one utterance per line and skips blank lines', () => {
    const text = [
      '{"input":"scan","expectedIntent":"scan_current_area"}',
      '',
      '{"input":"status","expectedIntent":"check_status"}',
    ].join('\n');
    expect(parseReviewFile(text).map((row) => row.input)).toEqual(['scan', 'status']);
  });

  it('defaults the id to the line number and the scenario to the Sol hub', () => {
    const [row] = parseReviewFile('\n{"input":"scan","expectedIntent":"scan_current_area"}');
    expect(row?.id).toBe('line-2');
    expect(row?.scenario).toBe('hub-sol');
  });

  it('names the line number of a line that is not JSON', () => {
    expect(() => parseReviewFile('{"input":"scan"\n')).toThrow(/line 1: not valid JSON/);
  });

  it('rejects a line that is a JSON list instead of an object', () => {
    expect(() => parseReviewFile('["scan"]')).toThrow(/expected a JSON object/);
  });

  it('rejects an intent id that is not in the catalog', () => {
    const text = '{"input":"go","expectedIntent":"navigate_too"}';
    expect(() => parseReviewFile(text)).toThrow(/unknown intent "navigate_too"/);
  });

  it('rejects an unknown speech act, entity type and scenario', () => {
    const base = { input: 'go', expectedIntent: 'navigate_to' };
    const badAct = JSON.stringify({ ...base, expectedSpeechAct: 'MAYBE' });
    const badEntity = JSON.stringify({
      ...base,
      expectedEntities: [{ type: 'planet', value: 'sol' }],
    });
    const badScenario = JSON.stringify({ ...base, scenario: 'orbit-2' });
    expect(() => parseReviewFile(badAct)).toThrow(/unknown speech act "MAYBE"/);
    expect(() => parseReviewFile(badEntity)).toThrow(/unknown entity type "planet"/);
    expect(() => parseReviewFile(badScenario)).toThrow(/unknown scenario "orbit-2"/);
  });

  it('rejects a field the format does not define, so stray player data cannot pass', () => {
    const text = '{"input":"go","expectedIntent":"navigate_to","playerName":"Ada"}';
    expect(() => parseReviewFile(text)).toThrow(/unknown field playerName/);
  });

  it('rejects an entity whose value is neither text nor a number', () => {
    const text =
      '{"input":"go","expectedIntent":"navigate_to","expectedEntities":[{"type":"system","value":true}]}';
    expect(() => parseReviewFile(text)).toThrow(/value" must be text or a number/);
  });

  it('requires an input and an expected intent', () => {
    expect(() => parseReviewFile('{"expectedIntent":"navigate_to"}')).toThrow(
      /"input" is required/
    );
    expect(() => parseReviewFile('{"input":"go"}')).toThrow(/"expectedIntent" is required/);
  });

  it('rejects two lines that share an id', () => {
    const text = [
      '{"id":"same","input":"scan","expectedIntent":"scan_current_area"}',
      '{"id":"same","input":"status","expectedIntent":"check_status"}',
    ].join('\n');
    expect(() => parseReviewFile(text)).toThrow(/id "same" appears twice/);
  });

  it('rejects a file with no utterances', () => {
    expect(() => parseReviewFile('\n\n')).toThrow(/has no utterances/);
  });

  it('accepts the clarify and unsupported labels next to catalog intents', () => {
    const text = [
      '{"input":"go there","expectedIntent":"clarify"}',
      '{"input":"refuel","expectedIntent":"unsupported"}',
    ].join('\n');
    expect(parseReviewFile(text).map((row) => row.expectedIntent)).toEqual([
      'clarify',
      'unsupported',
    ]);
  });
});

describe('NLU review fixtures', () => {
  it('turns a clarify label into a clarification expectation', () => {
    const fixture = reviewToFixture(review({ expectedIntent: 'clarify' }));
    expect(fixture.expected).toEqual({ needsClarification: true });
  });

  it('turns a none label into a safety-only expectation with no intent check', () => {
    const fixture = reviewToFixture(
      review({ expectedIntent: 'none', expectedSpeechAct: 'QUESTION' })
    );
    expect(fixture.expected).toEqual({ speechAct: 'QUESTION' });
  });

  it('turns an unsupported label into no intent and no outcome', () => {
    const fixture = reviewToFixture(review({ expectedIntent: 'unsupported' }));
    expect(fixture.expected).toEqual({ intentId: null, outcome: 'none' });
  });

  it('keeps the speech act, entities and follow-up line in the fixture', () => {
    const fixture = reviewToFixture(
      review({
        expectedSpeechAct: 'COMMAND',
        expectedEntities: [{ type: 'system', value: 'sol' }],
        after: 'yes',
      })
    );
    expect(fixture.expected).toEqual({
      intentId: 'navigate_to',
      speechAct: 'COMMAND',
      entities: [{ type: 'system', value: 'sol' }],
    });
    expect(fixture.after).toBe('yes');
    expect(fixture.stateScenario).toBe('hub-sol');
  });

  it('names only scenarios the benchmark knows', () => {
    expect(NLU_SCENARIOS.has(reviewToFixture(review()).stateScenario)).toBe(true);
  });
});

describe('NLU review patterns', () => {
  it('replaces a resolved system name with its type', () => {
    expect(patternOf('Take me to Sol', SOL_STATE)).toBe('take me to <system>');
  });

  it('gives two names of one type the same pattern', () => {
    expect(patternOf('take me to Sol', SOL_STATE)).toBe(patternOf('take me to Tesla', SOL_STATE));
  });

  it('keeps words that resolve to no entity', () => {
    expect(patternOf('take me to Narnia', SOL_STATE)).toBe('take me to narnia');
  });

  it('normalizes case and framing before it compares lines', () => {
    expect(normalizedKey('Could you please scan?')).toBe(normalizedKey('could you please scan'));
  });
});

describe('NLU review report', () => {
  it('groups repeated unrecognized lines under one pattern', () => {
    const reviews = [
      review({ id: 'a', input: 'take me to sol' }),
      review({ id: 'b', input: 'take me to tesla' }),
    ];
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observerFrom({}));
    expect(report.unrecognized).toHaveLength(1);
    expect(report.unrecognized[0]?.pattern).toBe('take me to <system>');
    expect(report.unrecognized[0]?.rows).toHaveLength(2);
    expect(formatNluReviewReport(report)).toContain('(repeated)');
  });

  it('lists a line that gets the wrong intent as unrecognized', () => {
    const reviews = [review({ id: 'a', input: 'take me to sol' })];
    const observe = observerFrom({
      'take me to sol': observation({ intentId: 'check_status' }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.unrecognized).toHaveLength(1);
    expect(formatNluReviewReport(report)).toContain(
      'intentId: expected navigate_to, got check_status'
    );
  });

  it('leaves out a line whose checks all hold', () => {
    const reviews = [review({ id: 'a', input: 'take me to sol' })];
    const observe = observerFrom({
      'take me to sol': observation({ intentId: 'navigate_to' }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.unrecognized).toEqual([]);
    expect(report.benchmark.statusCounts.pass).toBe(1);
  });

  it('groups a line with a missing entity under its pattern', () => {
    const reviews = [
      review({
        id: 'a',
        input: 'take me to sol',
        expectedEntities: [{ type: 'system', value: 'sol' }],
      }),
    ];
    const observe = observerFrom({
      'take me to sol': observation({ intentId: 'navigate_to' }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.missingEntities).toHaveLength(1);
    expect(formatNluReviewReport(report)).toContain('entities: expected system:sol, got none');
  });

  it('reports one line with two labels in the same state as a conflict', () => {
    const reviews = [
      review({ id: 'a', input: 'where is sol', expectedIntent: 'inspect_location' }),
      review({ id: 'b', input: 'where is sol', expectedIntent: 'navigate_to' }),
    ];
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observerFrom({}));
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]?.rows.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('does not call one line a conflict when the state or follow-up differs', () => {
    const reviews = [
      review({ id: 'a', input: 'yes', expectedIntent: 'navigate_to', after: 'take me to sol' }),
      review({ id: 'b', input: 'yes', expectedIntent: 'check_status' }),
      review({ id: 'c', input: 'yes', expectedIntent: 'check_status', scenario: 'landed' }),
    ];
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observerFrom({}));
    expect(report.conflicts).toEqual([]);
  });

  it('flags a question that proposes a change as unsafe', () => {
    const reviews = [
      review({
        id: 'q',
        input: 'can I scan?',
        expectedSpeechAct: 'QUESTION',
        expectedIntent: 'scan_current_area',
      }),
    ];
    const observe = observerFrom({
      'can I scan?': observation({ speechAct: 'QUESTION', mutationProposed: true }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.unsafeCases.map((item) => item.kind)).toEqual(['unsafe']);
    expect(report.benchmark.unsafeMutationProposals).toBe(1);
  });

  it('flags a negated line that the parser reads as a plain command for review', () => {
    const reviews = [
      review({ id: 'n', input: "Don't scan the system.", expectedIntent: 'scan_current_area' }),
    ];
    const observe = observerFrom({
      "Don't scan the system.": observation({ speechAct: 'COMMAND' }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.unsafeCases.map((item) => item.kind)).toEqual(['review']);
  });

  it('leaves out a negated line that the parser already reads as a negation', () => {
    const reviews = [
      review({ id: 'n', input: "Don't scan the system.", expectedIntent: 'scan_current_area' }),
    ];
    const observe = observerFrom({
      "Don't scan the system.": observation({ speechAct: 'NEGATED_COMMAND' }),
    });
    const report = buildNluReviewReport(reviews, NLU_SCENARIOS, observe);
    expect(report.unsafeCases).toEqual([]);
  });

  it('puts the safety counts before the sections and writes None for an empty section', () => {
    const report = buildNluReviewReport(
      [review({ id: 'a', input: 'scan', expectedIntent: 'scan_current_area' })],
      NLU_SCENARIOS,
      observerFrom({ scan: observation({ intentId: 'scan_current_area' }) })
    );
    const text = formatNluReviewReport(report);
    expect(text).toContain('Reviewed utterances: 1. Passing 1, not passing 0.');
    expect(text.indexOf('Safety (target 0)')).toBeLessThan(text.indexOf('## Unrecognized'));
    expect(text).toContain('## Missing entity patterns\nNone.');
  });

  it('scores a reviewed line with the real pipeline', () => {
    const report = buildNluReviewReport(
      parseReviewFile(
        '{"input":"scan the system","expectedIntent":"scan_current_area","scenario":"hub-unscanned"}'
      )
    );
    expect(report.benchmark.statusCounts.pass).toBe(1);
  });
});
