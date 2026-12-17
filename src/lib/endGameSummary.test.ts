import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buildEndGameSummary } from './endGameSummary';

describe('buildEndGameSummary', () => {
  const base = createInitialGameState('end-game-summary-seed');

  it('reports no debug command on a clean run', () => {
    expect(buildEndGameSummary(base).debugCommandUsed).toBe(false);
  });

  it('reports the debug-command flag of the run', () => {
    const used = { ...base, debug: { ...base.debug, commandUsed: true } };
    expect(buildEndGameSummary(used).debugCommandUsed).toBe(true);
  });
});
