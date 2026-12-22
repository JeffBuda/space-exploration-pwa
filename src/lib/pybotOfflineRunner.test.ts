import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { resolveOfflineProgression } from '@/engine/offlineProgression';
import { gameReducer } from '@/game/gameReducer';
import { buildCharterLaunchMemory, readCharterFromMemory } from './pybotCharterConfig';
import { AUTOBOT_SURVEY_CHARTER_ID, AUTOBOT_SURVEY_CHARTER_SOURCE } from './pybotLibrary';
import { createPyBotOfflineAdvancer } from './pybotOfflineRunner';
import { seedPyBotRng } from './pybotRuntime';

const SEED = 'offline-pybot-parity-01';

describe('createPyBotOfflineAdvancer — deterministic offline AutoPylot catch-up', () => {
  it('advances an active AutoBot Survey Charter deterministically offline without double-counting time', () => {
    const installed = gameReducer(createInitialGameState(SEED), {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    const active = gameReducer(
      { ...installed, gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 100, credits: 5000 },
      {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: AUTOBOT_SURVEY_CHARTER_ID,
          scriptName: 'AutoBot Survey Charter',
          source: AUTOBOT_SURVEY_CHARTER_SOURCE,
          languageVersion: 1,
          initialMemory: buildCharterLaunchMemory(
            {},
            {
              objective: 'SURVEY_SYSTEMS',
              targetSystemCount: 2,
              orders: { minEnergyReserve: 5, scanSystems: true, scanBodies: false },
            },
            100
          ),
          rng: seedPyBotRng(SEED),
        },
      }
    );

    const advancer = createPyBotOfflineAdvancer();
    const res1 = resolveOfflineProgression(
      active,
      1000 + 3_600_000,
      1000,
      false,
      undefined,
      advancer
    );
    const res2 = resolveOfflineProgression(
      active,
      1000 + 3_600_000,
      1000,
      false,
      undefined,
      advancer
    );

    // Deterministic replay: identical output for identical inputs
    expect(res1.state).toEqual(res2.state);
    expect(res1.state.pybot.mode).toBe('PAUSED');
    const charter = readCharterFromMemory(res1.state.pybot.memory);
    expect(charter.completed).toBe(true);
    expect(charter.systemsSurveyed).toBe(2);
    // Elapsed time should not overshoot the offline stretch
    expect(res1.state.elapsedSeconds).toBeLessThanOrEqual(active.elapsedSeconds + 3600.1);
  });

  it('finishes remaining offline seconds cleanly after a quick charter completes', () => {
    const installed = gameReducer(createInitialGameState(SEED), {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    const active = gameReducer(
      { ...installed, gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 50, maxEnergy: 100 },
      {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: AUTOBOT_SURVEY_CHARTER_ID,
          scriptName: 'AutoBot Survey Charter',
          source: AUTOBOT_SURVEY_CHARTER_SOURCE,
          languageVersion: 1,
          initialMemory: buildCharterLaunchMemory(
            {},
            { objective: 'SCAN_CURRENT_SYSTEM', orders: { minEnergyReserve: 10 } },
            100
          ),
          rng: seedPyBotRng(SEED),
        },
      }
    );

    const res = resolveOfflineProgression(
      active,
      1000 + 600_000,
      1000,
      false,
      undefined,
      createPyBotOfflineAdvancer()
    );
    expect(res.state.scannedSystemIds).toContain(active.currentLocationId);
    expect(res.state.pybot.mode).toBe('PAUSED');
    // Passive solar regen still applied for the rest of the 10-minute offline window (+10 EN minus 5 EN scan)
    expect(res.state.currentEnergy).toBeGreaterThan(50);
  });
});
