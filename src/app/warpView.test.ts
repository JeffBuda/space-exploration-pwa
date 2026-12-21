import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildWarpView } from './warpView';

const base = createInitialGameState('warp-view-seed');

function inTransit(): GameState {
  return {
    ...base,
    gamePhase: 'IN_TRANSIT',
    activeHop: {
      fromNodeId: 'sol',
      toNodeId: 'destination',
      remainingSeconds: 177,
      energyCost: 5,
    },
  };
}

describe('buildWarpView', () => {
  it('formats the time left and the arrival clock from the injected now', () => {
    const now = new Date(2026, 11, 8, 19, 30, 0).getTime();
    const view = buildWarpView(inTransit(), now);
    expect(view.arrivesIn).toBe('2:57');
    expect(view.arrivalClock).toBe(
      new Date(now + 177_000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    );
  });

  it('is zero without an active hop', () => {
    expect(buildWarpView({ ...base, activeHop: null }, 0)).toMatchObject({ arrivesIn: '0:00' });
  });
});
