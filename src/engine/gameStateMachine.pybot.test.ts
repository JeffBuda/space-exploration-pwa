import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import {
  INITIAL_PYBOT_SLICE,
  PYBOT_MEMORY_MAX_BYTES,
  PYBOT_SOURCE_MAX_BYTES,
} from '@/engine/gameStateMachine.pybot';
import type { GameState, PyBotSlice } from '@/engine/gameStateMachine.types';
import { resolveOfflineProgression } from '@/engine/offlineProgression';
import { gameReducer } from '@/game/gameReducer';

const SEED = 'pybot-s8-1-seed';

function started(): GameState {
  return gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function activated(state = started(), source = 'def main():\n    return None\n'): GameState {
  return gameReducer(state, {
    type: 'PYBOT_ACTIVATE',
    payload: {
      scriptId: 'script-1',
      scriptName: 'Miner',
      source,
      languageVersion: 1,
    },
  });
}

describe('S8-1: PyBot lifecycle actions in gameReducer', () => {
  it('initializes new runs with an IDLE PyBot slice', () => {
    const state = createInitialGameState(SEED);
    expect(state.pybot).toEqual(INITIAL_PYBOT_SLICE);
  });

  it('activates, pauses, resumes, resets memory, and deactivates cleanly', () => {
    const active = activated();
    expect(active.pybot.mode).toBe('ACTIVE');
    expect(active.pybot.scriptId).toBe('script-1');
    expect(active.pybot.scriptName).toBe('Miner');

    const paused = gameReducer(active, { type: 'PYBOT_PAUSE' });
    expect(paused.pybot.mode).toBe('PAUSED');

    const resumed = gameReducer(paused, { type: 'PYBOT_RESUME' });
    expect(resumed.pybot.mode).toBe('ACTIVE');

    const withMemory: GameState = {
      ...resumed,
      pybot: { ...resumed.pybot, memory: { step: 3 } },
    };
    const reset = gameReducer(withMemory, { type: 'PYBOT_RESET_MEMORY' });
    expect(reset.pybot.memory).toEqual({});

    const idle = gameReducer(reset, { type: 'PYBOT_DEACTIVATE' });
    expect(idle.pybot.mode).toBe('IDLE');
  });

  it('rejects activation during INSTALL_GATE, END_GAME, or with oversized source', () => {
    const install = createInitialGameState(SEED);
    expect(activated(install)).toBe(install);

    const endGame: GameState = { ...started(), gamePhase: 'END_GAME' };
    expect(activated(endGame)).toBe(endGame);

    const huge = 'x'.repeat(PYBOT_SOURCE_MAX_BYTES + 1);
    const base = started();
    expect(activated(base, huge)).toBe(base);
  });
});

describe('S8-1: atomic PYBOT_STEP reducer action', () => {
  it('applies planned PyBot-callable actions and commit atomically', () => {
    const state = activated();
    const commit: PyBotSlice = {
      ...state.pybot,
      memory: { scanned: true },
      lastFingerprint: 'fp-1',
      lastRunAtSeconds: state.elapsedSeconds,
      nextHeartbeatAtSeconds: state.elapsedSeconds + 10,
      counters: { runs: 1, commandsSent: 1 },
    };
    const next = gameReducer(state, {
      type: 'PYBOT_STEP',
      payload: {
        commit,
        actions: [{ type: 'ENTER_MARKET' }],
      },
    });
    expect(next.gamePhase).toBe('SPACEPORT_MARKET');
    expect(next.pybot.memory).toEqual({ scanned: true });
    expect(next.pybot.counters).toEqual({ runs: 1, commandsSent: 1 });
    expect(next.pybot.mode).toBe('ACTIVE');
  });

  it('leaves state strictly unchanged if an action in PYBOT_STEP is not PyBot-callable (default deny)', () => {
    const state = activated();
    const commit: PyBotSlice = {
      ...state.pybot,
      counters: { runs: 1, commandsSent: 1 },
    };
    const next = gameReducer(state, {
      type: 'PYBOT_STEP',
      payload: {
        commit,
        actions: [{ type: 'DEBUG_SET_CREDITS', payload: { credits: 999_999 } }],
      },
    });
    expect(next).toBe(state);
  });

  it('rolls back atomically if planned actions change nothing or commit is invalid', () => {
    const state = activated();
    const commit: PyBotSlice = {
      ...state.pybot,
      counters: { runs: 1, commandsSent: 1 },
    };
    // TAKE_OFF is illegal in STAR_SYSTEM_HUB -> changes nothing -> entire PYBOT_STEP rolls back
    const noop = gameReducer(state, {
      type: 'PYBOT_STEP',
      payload: { commit, actions: [{ type: 'TAKE_OFF' }] },
    });
    expect(noop).toBe(state);

    // Oversized memory commit -> rejected
    const oversizedCommit: PyBotSlice = {
      ...state.pybot,
      memory: { big: 'a'.repeat(PYBOT_MEMORY_MAX_BYTES + 10) },
      counters: { runs: 1, commandsSent: 0 },
    };
    expect(gameReducer(state, { type: 'PYBOT_STEP', payload: { commit: oversizedCommit } })).toBe(
      state
    );

    // Non-monotonic counter -> rejected
    const withRuns: GameState = {
      ...state,
      pybot: { ...state.pybot, counters: { runs: 5, commandsSent: 2 } },
    };
    const regressed: PyBotSlice = {
      ...withRuns.pybot,
      counters: { runs: 4, commandsSent: 2 },
    };
    expect(gameReducer(withRuns, { type: 'PYBOT_STEP', payload: { commit: regressed } })).toBe(
      withRuns
    );
  });
});

describe('S8-1: captain override, AutoBot exclusivity, END_GAME, and offline wake', () => {
  it('pauses ACTIVE PyBot on any non-passive gameplay action outside PYBOT_STEP', () => {
    const state = activated();
    const afterManualMarket = gameReducer(state, { type: 'ENTER_MARKET' });
    expect(afterManualMarket.gamePhase).toBe('SPACEPORT_MARKET');
    expect(afterManualMarket.pybot.mode).toBe('PAUSED');
  });

  it('keeps ACTIVE PyBot running on passive actions like TICK and TIME_SKIP_CLICK', () => {
    const state = activated();
    const afterTick = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 1000, deltaSeconds: 1 },
    });
    expect(afterTick.pybot.mode).toBe('ACTIVE');

    const afterMenu = gameReducer(afterTick, { type: 'TOGGLE_SYSTEM_MENU' });
    expect(afterMenu.pybot.mode).toBe('ACTIVE');
  });

  it('enforces AutoBot exclusivity in both directions', () => {
    const base = started();
    const withAutoBot = gameReducer(base, {
      type: 'START_AUTOBOT_CHARTER',
      payload: { objective: 'SCAN_CURRENT_SYSTEM' },
    });
    expect(withAutoBot.autobot.mode).toBe('ACTIVE');

    // Activating PyBot pauses AutoBot
    const pybotWins = activated(withAutoBot);
    expect(pybotWins.pybot.mode).toBe('ACTIVE');
    expect(pybotWins.autobot.mode).toBe('PAUSED');

    // Resuming AutoBot pauses PyBot
    const autobotWins = gameReducer(pybotWins, {
      type: 'SET_AUTOBOT_MODE',
      payload: { mode: 'ACTIVE', reason: 'Captain resumed AutoBot' },
    });
    expect(autobotWins.autobot.mode).toBe('ACTIVE');
    expect(autobotWins.pybot.mode).toBe('PAUSED');
  });

  it('records offlineSeconds on an ACTIVE PyBot after offline progression and transitions to ENDED on END_GAME', () => {
    const state = activated();
    const res = resolveOfflineProgression(state, 10_000 + 30_000, 10_000, false);
    expect(res.state.pybot.mode).toBe('ACTIVE');
    expect(res.state.pybot.offlineSeconds).toBe(30);

    // Triggering bankruptcy during offline progression moves PyBot to ENDED
    const broke: GameState = {
      ...state,
      credits: state.bankruptcyCreditLimit,
      pendingMaintenanceCredits: 500,
    };
    const bankrupt = resolveOfflineProgression(broke, 10_000 + 7_200_000, 10_000, false);
    expect(bankrupt.state.gamePhase).toBe('END_GAME');
    expect(bankrupt.state.pybot.mode).toBe('ENDED');
  });
});
