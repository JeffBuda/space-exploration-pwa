/**
 * Save migration for the AutoPylot (`pybot`) slice (SPEC.md section 7, P1-C).
 * Legacy saves without `pybot` hydrate cleanly to `INITIAL_PYBOT_SLICE` (IDLE / paused,
 * never auto-enabled). Legacy saves with a valid `pybot` slice missing `lastVerifiedSnapshot`
 * backfill `lastVerifiedSnapshot: ''`. Corrupted, oversized, or fuzzed slices reset safely
 * to IDLE without discarding the rest of the player's save.
 */
import { INITIAL_PYBOT_SLICE, isValidPyBotSlice } from '@/engine/gameStateMachine.pybot';
import { isRecord } from '@/lib/records';

/** Give a save a valid `pybot` block: absent or damaged ones reset safely to IDLE. */
export function withPybotDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  if (!isRecord(state.pybot)) {
    return { ...state, pybot: INITIAL_PYBOT_SLICE };
  }
  const candidate =
    state.pybot.lastVerifiedSnapshot === undefined
      ? { ...state.pybot, lastVerifiedSnapshot: '' }
      : state.pybot;
  if (isValidPyBotSlice(candidate)) {
    return candidate === state.pybot ? state : { ...state, pybot: candidate };
  }
  return { ...state, pybot: INITIAL_PYBOT_SLICE };
}
