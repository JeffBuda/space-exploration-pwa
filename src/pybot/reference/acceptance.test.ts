import { describe, expect, it } from 'vitest';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { checkSource, type CheckedProgram } from '../check/check';
import { runHeadless, type HeadlessResult } from '../runner/harness';
import { REFERENCE_BOT_SOURCE } from './referenceBot';

interface PinnedAcceptance {
  readonly seed: string;
  readonly expectedHash: string;
}

const PINNED_SEEDS: readonly PinnedAcceptance[] = [
  { seed: 'pybot-accept-01', expectedHash: '5f23c63f' },
  { seed: 'pybot-accept-02', expectedHash: '861f3396' },
  { seed: 'pybot-accept-03', expectedHash: '9cef9626' },
  { seed: 'pybot-accept-04', expectedHash: 'ee462e63' },
  { seed: 'pybot-accept-05', expectedHash: 'ee961972' },
];

const MAX_STEPS = 100_000;
const MAX_GAME_SECONDS = 1_000_000;
const SEED_TIMEOUT_MS = 120_000;

function checkedReference(): CheckedProgram {
  const checked = checkSource(REFERENCE_BOT_SOURCE);
  if (!checked.ok) {
    throw new Error(`referenceBot.py failed Check: ${JSON.stringify(checked.diagnostics)}`);
  }
  return checked.program;
}

function initialRunState(seed: string): GameState {
  return gameReducer(createInitialGameState(seed), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function fnv1aHex(input: string): string {
  const hash = Array.from(input).reduce(
    (acc, ch) => Math.imul(acc ^ ch.charCodeAt(0), 0x01000193) >>> 0,
    0x811c9dc5
  );
  return hash.toString(16).padStart(8, '0');
}

function resultHash(seed: string, result: HeadlessResult<GameState>): string {
  const payload = {
    seed,
    outcome: result.state.endGameOutcome?.outcome ?? null,
    discovered: [...result.state.discoveredElementIds].sort((a, b) => a - b),
    credits: result.state.credits,
    elapsedSeconds: result.state.elapsedSeconds,
    runs: result.pybot.counters.runs,
    commandsSent: result.pybot.counters.commandsSent,
  };
  return fnv1aHex(JSON.stringify(payload));
}

function runSeed(program: CheckedProgram, seed: string): HeadlessResult<GameState> {
  return runHeadless({
    program,
    initialState: initialRunState(seed),
    reduce: gameReducer,
    observe: (state) => observe(state, REGISTRY),
    callable: () => true,
    fastForward: true,
    autoAcknowledgePendingResult: true,
    maxSteps: MAX_STEPS,
    maxGameSeconds: MAX_GAME_SECONDS,
    seed: 0,
  });
}

describe('Phase 5 reference script (S5-1, S5-2)', () => {
  it('passes PyBot v1 Check with zero diagnostics', () => {
    const checked = checkSource(REFERENCE_BOT_SOURCE);
    expect(checked.ok ? [] : checked.diagnostics).toEqual([]);
  });

  it.each(PINNED_SEEDS)(
    'wins CODEX_VICTORY with zero faults for seed $seed and matches pinned hash $expectedHash',
    ({ seed, expectedHash }) => {
      const program = checkedReference();
      const result = runSeed(program, seed);
      expect(result.stopReason).toBe('ENDED');
      expect(result.pybot.fault).toBeNull();
      expect(result.pybot.mode).toBe('ENDED');
      expect(result.state.gamePhase).toBe('END_GAME');
      expect(result.state.endGameOutcome?.outcome).toBe('CODEX_VICTORY');
      expect(result.state.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
      expect(resultHash(seed, result)).toBe(expectedHash);
    },
    SEED_TIMEOUT_MS
  );

  it(
    'reproduces the exact same hash on a second run of pybot-accept-01',
    () => {
      const program = checkedReference();
      const replay = runSeed(program, PINNED_SEEDS[0].seed);
      expect(resultHash(PINNED_SEEDS[0].seed, replay)).toBe(PINNED_SEEDS[0].expectedHash);
    },
    SEED_TIMEOUT_MS
  );
});
