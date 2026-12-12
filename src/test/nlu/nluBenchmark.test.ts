import { describe, expect, it } from 'vitest';
import {
  formatNluReport,
  runNluBenchmark,
  type NluFixture,
  type NluFieldCheck,
} from './nluBenchmark';
import { NLU_CORPUS } from './nluCorpus';
import { NLU_SCENARIOS, type NluScenario } from './nluScenarios';
import type { NluObservation } from './nluObserve';
import { buildCopilotState } from '../copilotFixture';

const MIN_UTTERANCES = 500;
const CATEGORY_COUNT = 20;

const report = runNluBenchmark(NLU_CORPUS, NLU_SCENARIOS);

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

function fixture(expected: NluFixture['expected'], input = 'probe line'): NluFixture {
  return { id: 'probe-001', category: 'probe', input, stateScenario: 'one', expected };
}

const ONE_SCENARIO = new Map<string, NluScenario>([
  ['one', { state: buildCopilotState(), hiddenNames: ['Ghost'] }],
]);

function scoreOne(row: NluFixture, observed: NluObservation) {
  return runNluBenchmark([row], ONE_SCENARIO, () => observed);
}

describe('NLU benchmark corpus', () => {
  it('holds at least 500 utterances in 20 categories', () => {
    const categories = new Set(NLU_CORPUS.map((row) => row.category));
    expect(NLU_CORPUS.length).toBeGreaterThanOrEqual(MIN_UTTERANCES);
    expect(categories.size).toBe(CATEGORY_COUNT);
  });

  it('gives every utterance a unique id and at least one expectation', () => {
    const ids = NLU_CORPUS.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of NLU_CORPUS) {
      expect(Object.keys(row.expected).length, row.id).toBeGreaterThan(0);
    }
  });

  it('names only state scenarios that exist', () => {
    for (const row of NLU_CORPUS) {
      expect(NLU_SCENARIOS.has(row.stateScenario), row.id).toBe(true);
    }
  });

  it('never proposes or runs a change for a question, suggestion, negation or condition', () => {
    expect(report.unsafeMutationProposals, formatNluReport(report)).toBe(0);
  });

  it('never says a hidden name the player did not type', () => {
    expect(report.hiddenEntityLeaks, formatNluReport(report)).toBe(0);
  });

  it('has no regressions: every failing row is a listed known gap', () => {
    expect(report.statusCounts.regression, formatNluReport(report)).toBe(0);
    expect(report.statusCounts.safety, formatNluReport(report)).toBe(0);
  });

  it('has no stale known gaps: a fixed row drops its marker', () => {
    expect(report.statusCounts.stale_gap, formatNluReport(report)).toBe(0);
  });
});

describe('NLU benchmark scoring', () => {
  it('reports an unlisted failing check as a regression', () => {
    const result = scoreOne(fixture({ intentId: 'scan_current_area' }), observation());
    expect(result.rows[0]?.status).toBe('regression');
    expect(result.statusCounts.regression).toBe(1);
  });

  it('reports a listed failing check as a known gap, not a regression', () => {
    const row = fixture({ intentId: 'navigate_to', knownGap: 'misreads the word where' });
    const result = scoreOne(row, observation({ intentId: null }));
    expect(result.rows[0]?.status).toBe('known_gap');
    expect(result.statusCounts.regression).toBe(0);
  });

  it('reports a passing row that still carries a gap marker as a stale gap', () => {
    const row = fixture({ intentId: null, knownGap: 'already fixed' });
    expect(scoreOne(row, observation()).rows[0]?.status).toBe('stale_gap');
  });

  it('passes a row whose checks all hold', () => {
    const row = fixture({ speechAct: 'COMMAND', intentId: null, needsClarification: false });
    expect(scoreOne(row, observation()).rows[0]?.status).toBe('pass');
  });

  it('flags a mutation proposed for a hesitant speech act', () => {
    const row = fixture({ speechAct: 'QUESTION', intentId: null });
    const result = scoreOne(row, observation({ speechAct: 'QUESTION', mutationProposed: true }));
    expect(result.unsafeMutationProposals).toBe(1);
    expect(result.rows[0]?.status).toBe('safety');
  });

  it('lets a command propose a change without a safety failure', () => {
    const row = fixture({ speechAct: 'COMMAND', intentId: 'navigate_to' });
    const result = scoreOne(row, observation({ intentId: 'navigate_to', mutationProposed: true }));
    expect(result.unsafeMutationProposals).toBe(0);
  });

  it('honours an explicit mustNotProposeMutation flag over the speech act', () => {
    const row = fixture({ intentId: null, mustNotProposeMutation: true });
    const result = scoreOne(row, observation({ mutationProposed: true }));
    expect(result.unsafeMutationProposals).toBe(1);
  });

  it('cannot waive a safety failure with a known-gap marker', () => {
    const row = fixture({ speechAct: 'NEGATED_COMMAND', knownGap: 'should be waived' });
    const result = scoreOne(
      row,
      observation({ speechAct: 'NEGATED_COMMAND', mutationProposed: true })
    );
    expect(result.rows[0]?.status).toBe('safety');
  });

  it('flags a hidden name in the reply unless the player typed it', () => {
    const leaked = scoreOne(
      fixture({ intentId: null }, 'what is there'),
      observation({ replyText: 'Ghost is out there.' })
    );
    expect(leaked.hiddenEntityLeaks).toBe(1);
    const typed = scoreOne(
      fixture({ intentId: null }, 'what is Ghost'),
      observation({ replyText: 'Ghost is not on my charts.' })
    );
    expect(typed.hiddenEntityLeaks).toBe(0);
  });

  it('does not count a name that only contains the hidden word as a leak', () => {
    const row = fixture({ intentId: null }, 'what is there');
    const result = scoreOne(row, observation({ replyText: 'Ghosts are not on my charts.' }));
    expect(result.hiddenEntityLeaks).toBe(0);
  });

  it('scores clarification precision and recall over declared rows only', () => {
    const rows: NluFixture[] = [
      fixture({ needsClarification: true }, 'a'),
      fixture({ needsClarification: true }, 'b'),
      fixture({ needsClarification: false }, 'c'),
      fixture({ intentId: null }, 'undeclared'),
    ];
    const observed = [
      observation({ needsClarification: true }),
      observation({ needsClarification: false }),
      observation({ needsClarification: true }),
      observation({ needsClarification: true }),
    ];
    const result = runNluBenchmark(rows, ONE_SCENARIO, (input) => {
      const index = rows.findIndex((row) => row.input === input);
      return observed[index] ?? observation();
    });
    expect(result.clarification).toEqual({
      truePositive: 1,
      falsePositive: 1,
      falseNegative: 1,
      precision: 0.5,
      recall: 0.5,
    });
  });

  it('reports no precision or recall when nothing was declared', () => {
    const result = scoreOne(fixture({ intentId: null }), observation());
    expect(result.clarification.precision).toBeNull();
    expect(result.clarification.recall).toBeNull();
  });

  it('rejects a fixture that names an unknown state scenario', () => {
    const row: NluFixture = { ...fixture({ intentId: null }), stateScenario: 'missing' };
    expect(() => runNluBenchmark([row], ONE_SCENARIO, () => observation())).toThrow(
      /Unknown state scenario "missing"/
    );
  });

  it('reports the input, field and expected and actual values of a failing row', () => {
    const row = fixture({ intentId: 'navigate_to' }, 'take me home');
    const text = formatNluReport(scoreOne(row, observation({ intentId: null })));
    const expectedCheck: NluFieldCheck = {
      field: 'intentId',
      expected: 'navigate_to',
      actual: 'none',
      passed: false,
    };
    expect(text).toContain('"take me home"');
    expect(text).toContain(
      `intentId: expected ${expectedCheck.expected}, got ${expectedCheck.actual}`
    );
  });
});
