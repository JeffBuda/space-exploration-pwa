import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { COMMANDS } from './commands';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';

const hop = { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 60, energyCost: 5 };
const acknowledge: GameAction = { type: 'MINIGAME_ACKNOWLEDGE_RESULT' };

function breached(seed: string): GameState {
  const base = createInitialGameState(seed);
  const ambushed = gameReducer(
    { ...base, gamePhase: 'IN_TRANSIT', activeHop: hop },
    { type: 'TRIGGER_PIRATE_AMBUSH' }
  );
  return gameReducer(ambushed, { type: 'PIRATE_BREACH' });
}

describe('the acknowledgement PyBot may call (OQ-10)', () => {
  it('settles a pending pirate-breach result and keeps it as the last result', () => {
    expect(COMMANDS.MINIGAME_ACKNOWLEDGE_RESULT.pybot).toBeDefined();
    const pending = breached('s1');
    expect(pending.minigames.pendingResult).not.toBeNull();

    const settled = gameReducer(pending, acknowledge);

    expect(settled.minigames.pendingResult).toBeNull();
    expect(settled.minigames.active).toBeNull();
    expect(settled.minigames.lastResult?.won).toBe(false);
  });

  it('changes nothing when no result is pending', () => {
    const idle = createInitialGameState('s1');
    expect(gameReducer(idle, acknowledge)).toBe(idle);

    const settled = gameReducer(breached('s1'), acknowledge);
    expect(gameReducer(settled, acknowledge)).toBe(settled);
  });
});
