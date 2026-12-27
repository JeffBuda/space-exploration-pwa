/** `debug check`: run every integrity check against the whole game and list one row per check. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { HOLDINGS_CHECKS } from './holdingsChecks';
import { MAP_CHECKS } from './mapChecks';
import type { Check } from './checkTypes';
import { viewOfRows } from './mapViews';
import type { DebugRow, DebugView } from './types';

const MAX_DETAIL = 50;

function checkRow(check: Check, state: GameState): DebugRow {
  const problems = check.problems(state);
  const failing = problems.length > 0;
  const more = problems.length - MAX_DETAIL;
  return {
    id: check.id,
    name: check.title,
    fields: {
      result: failing ? 'FAIL' : 'pass',
      problems: problems.length,
      ...(failing ? { first: problems[0] } : {}),
    },
    detail: [...problems.slice(0, MAX_DETAIL), ...(more > 0 ? [`…and ${String(more)} more.`] : [])],
  };
}

export function checkView(state: GameState, line: string): DebugView {
  const rows = [...MAP_CHECKS, ...HOLDINGS_CHECKS].map((check) => checkRow(check, state));
  const failed = rows.filter((row) => row.fields.result === 'FAIL').length;
  const header =
    failed === 0
      ? `All ${String(rows.length)} checks pass.`
      : `${String(failed)} of ${String(rows.length)} checks failed. Say "then where result=FAIL then cat" for every problem.`;
  return viewOfRows(
    { one: 'check', many: 'checks', columns: ['result', 'problems', 'first'], header },
    rows,
    line
  );
}
