/**
 * Save migration for the PyBot slice (SPEC.md section 7, S8-1).
 * Pre-Phase-8 saves lack `pybot` and load unchanged with `INITIAL_PYBOT_SLICE`.
 * Any corrupted, oversized, or fuzzed `pybot` slice resets safely to IDLE without
 * discarding the rest of the player's save.
 */
import { INITIAL_PYBOT_SLICE, isValidPyBotSlice } from '@/engine/gameStateMachine.pybot';
import { isRecord } from '@/lib/records';

/** Give a save a valid `pybot` block: absent or damaged ones reset safely to IDLE. */
export function withPybotDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  if (isValidPyBotSlice(state.pybot)) return state;
  return { ...state, pybot: INITIAL_PYBOT_SLICE };
}
