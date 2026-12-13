import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { FREE_FALL_LOG } from '@/test/lander';
import { exportSave, importSave } from './persistence';

const SAVED_AT = 1_700_000_000_000;
const BASE = createInitialGameState('reload-seed');
const BODY_ID = Object.values(BASE.universeBodies)[0]?.[0]?.id ?? null;

const orbiting: GameState = {
  ...BASE,
  gamePhase: 'ORBITING_BODY',
  currentEnergy: 60,
  selectedBodyId: BODY_ID,
};

const reload = (state: GameState): GameState => {
  const run = importSave(exportSave(state, SAVED_AT));
  if (!run) throw new Error('the save did not load');
  return run.state;
};

const land = (state: GameState): GameState =>
  gameReducer(state, {
    type: 'DEBUG_START_MINIGAME',
    payload: { kind: 'MINING_PROBE_LANDER', practice: false },
  });

describe('a landing that has finished cannot be replayed by reloading', () => {
  it('the host submits at the finish, so a save taken after it holds the verdict until acknowledgement applies the cost', () => {
    const flying = land(orbiting);
    expect(flying.gamePhase).toBe('MINIGAME');
    const held = gameReducer(flying, { type: 'MINIGAME_SUBMIT', payload: { log: FREE_FALL_LOG } });
    const reloaded = reload(held);
    expect(reloaded.gamePhase).toBe('MINIGAME');
    expect(reloaded.minigames.active).not.toBeNull();
    expect(reloaded.minigames.pendingResult?.result.won).toBe(false);
    expect(reloaded.currentEnergy).toBe(flying.currentEnergy);
    const lost = gameReducer(reloaded, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(lost.minigames.active).toBeNull();
    expect(lost.gamePhase).toBe('ORBITING_BODY');
    expect(lost.currentEnergy).toBeLessThan(orbiting.currentEnergy);
    expect(lost.minigames.lastResult?.won).toBe(false);
  });

  it('a save taken mid-flight resumes the same seeded course with the attempt already burned', () => {
    const flying = land(orbiting);
    const reloaded = reload(flying);
    expect(reloaded.minigames.active?.key).toBe(flying.minigames.active?.key);
    expect(reloaded.minigames.attempts).toEqual(flying.minigames.attempts);
    expect(Object.values(reloaded.minigames.attempts)).toEqual([1]);
  });
});
