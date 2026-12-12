import type { NluFixture } from './nluBenchmark';
import { COMMAND_CORPUS } from './corpusCommands';
import { PHRASING_CORPUS } from './corpusPhrasing';
import { ROBUSTNESS_CORPUS } from './corpusRobustness';
import { SAFETY_CORPUS } from './corpusSafety';
import { NLU_KNOWN_GAPS } from './nluKnownGaps';

/** Adds each registered gap reason to its row. A row keeps its expectation, so a fix shows up. */
function withKnownGaps(rows: readonly NluFixture[]): NluFixture[] {
  return rows.map((row) => {
    const reason = NLU_KNOWN_GAPS.get(row.id);
    return reason === undefined ? row : { ...row, expected: { ...row.expected, knownGap: reason } };
  });
}

/** Every utterance of the StarBot natural-language benchmark, in category order. */
export const NLU_CORPUS: readonly NluFixture[] = withKnownGaps([
  ...COMMAND_CORPUS,
  ...PHRASING_CORPUS,
  ...ROBUSTNESS_CORPUS,
  ...SAFETY_CORPUS,
]);
