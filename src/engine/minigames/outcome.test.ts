import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../gameStateMachine';
import type { GameState } from '../gameStateMachine.types';
import { applyOutcome } from './outcome';
import type { Effect } from './outcome.types';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';

const base: GameState = {
  ...createInitialGameState('outcome-seed'),
  gamePhase: 'MINIGAME',
  currentEnergy: 40,
  maxEnergy: 100,
  credits: 50,
};

const apply = (...effects: Effect[]) => applyOutcome(base, effects);

describe('applyOutcome', () => {
  it('leaves the state alone for no effects', () => {
    expect(apply()).toBe(base);
  });

  it('returns to a phase', () => {
    expect(apply({ kind: 'RETURN_TO', phase: 'PIRATE_LOSS' }).gamePhase).toBe('PIRATE_LOSS');
  });

  it('raises a milestone counter by one', () => {
    const next = apply({ kind: 'MILESTONE', counter: 'piratesEvadedCount' });
    expect(next.milestones.piratesEvadedCount).toBe(base.milestones.piratesEvadedCount + 1);
    expect(next.milestones.tradesCompletedCount).toBe(base.milestones.tradesCompletedCount);
  });

  it('moves energy and credits by a whole number', () => {
    const next = apply({ kind: 'ENERGY', delta: -5.9 }, { kind: 'CREDITS', delta: 12.7 });
    expect(next.currentEnergy).toBe(35);
    expect(next.credits).toBe(62);
  });

  it('keeps energy between 0 and the maximum and credits at or above 0', () => {
    expect(apply({ kind: 'ENERGY', delta: -500 }).currentEnergy).toBe(0);
    expect(apply({ kind: 'ENERGY', delta: 500 }).currentEnergy).toBe(base.maxEnergy);
    expect(apply({ kind: 'CREDITS', delta: -500 }).credits).toBe(0);
  });

  it('applies the effects in order', () => {
    const next = apply(
      { kind: 'CREDITS', delta: -60 },
      { kind: 'CREDITS', delta: 30 },
      { kind: 'RETURN_TO', phase: 'IN_TRANSIT' },
      { kind: 'RETURN_TO', phase: 'ORBITING_BODY' }
    );
    expect(next.credits).toBe(30);
    expect(next.gamePhase).toBe('ORBITING_BODY');
  });

  it('does not change the state it was given', () => {
    const frozen = Object.freeze({ ...base, milestones: Object.freeze({ ...base.milestones }) });
    expect(() =>
      applyOutcome(frozen, [{ kind: 'MILESTONE', counter: 'safeLandingsCount' }])
    ).not.toThrow();
  });
});

describe('a game that declares its outcomes', () => {
  it('wins with the Jammer def: back to the hop and one more pirate evaded', () => {
    const won = SIGNAL_JAMMER_BINDING.onWin(base);
    expect(won.gamePhase).toBe('IN_TRANSIT');
    expect(won.milestones.piratesEvadedCount).toBe(base.milestones.piratesEvadedCount + 1);
    expect({ ...won, gamePhase: base.gamePhase, milestones: base.milestones }).toEqual(base);
  });

  it('loses with the Jammer def: the pirates take their toll', () => {
    expect(SIGNAL_JAMMER_BINDING.onLose(base)).toEqual({ ...base, gamePhase: 'PIRATE_LOSS' });
  });
});
