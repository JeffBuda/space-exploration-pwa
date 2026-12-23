import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { tickFor } from '@/test/warpAction';
import { gameReducer, reduceLogged } from './gameReducer';

describe('reduceLogged', () => {
  const start = createInitialGameState('reduce-logged');

  it('returns the same state the bare reducer would, with the entry stamped by the clock', () => {
    const action = { type: 'ENTER_MARKET' } as const;
    const { state, entry } = reduceLogged(start, action, () => 4_200);
    expect(state).toEqual(gameReducer(start, action));
    expect(entry?.timestampMs).toBe(4_200);
    expect(entry?.action.type).toBe('ENTER_MARKET');
  });

  it('returns no entry for a steady-state tick', () => {
    const { entry } = reduceLogged(start, tickFor(1), () => 1);
    expect(entry).toBeNull();
  });
});
