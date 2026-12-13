import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';

/** The reducer session of every game in the list, played through the practice start the Debug tools use. */
const START = createInitialGameState('registry-session');
const kinds = Object.keys(MINIGAME_DEFS) as MinigameKind[];

const economy = (state: GameState) => ({
  credits: state.credits,
  currentEnergy: state.currentEnergy,
  cargo: state.cargo,
  milestones: state.milestones,
  attempts: state.minigames.attempts,
  gamePhase: state.gamePhase,
});

const started = (kind: MinigameKind): GameState =>
  gameReducer(START, { type: 'DEBUG_START_MINIGAME', payload: { kind } });

/** Finish a run and acknowledge its held result, as the results screen's OK does. */
const finish = (state: GameState, action: Parameters<typeof gameReducer>[1]): GameState =>
  gameReducer(gameReducer(state, action), { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

describe.each(kinds)('the reducer session of %s', (kind) => {
  const binding = MINIGAME_DEFS[kind];

  it('starts a run on the shared MINIGAME phase, keyed to the seed and carrying its traits', () => {
    const state = started(kind);
    expect(state.gamePhase).toBe(binding.phase);
    expect(state.minigames.active).toMatchObject({ kind, traits: binding.traits });
    expect(state.minigames.active?.key.startsWith(`${START.originalSeed}::${kind}::`)).toBe(true);
  });

  it('settles the oracle’s log as a win, clears the run and restores the ship', () => {
    const run = started(kind);
    const active = run.minigames.active;
    if (!active) throw new Error('no run');
    const done = finish(run, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: binding.solve(active.key, active) },
    });
    expect(done.minigames.active).toBeNull();
    expect(done.minigames.lastResult).toMatchObject({ kind, won: true, practice: true });
    expect(economy(done)).toEqual(economy(START));
  });

  it('settles a forged log as a loss', () => {
    const done = finish(started(kind), {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 1, events: [] } },
    });
    expect(done.minigames.lastResult).toMatchObject({ kind, won: false });
    expect(done.minigames.active).toBeNull();
  });

  it('settles the d100 assist as the seeded roll says', () => {
    const run = started(kind);
    const roll = binding.assistRoll(run.minigames.active?.key ?? '');
    const done = finish(run, { type: 'MINIGAME_ASSIST' });
    expect(done.minigames.lastAssist).toEqual(roll);
    expect(done.minigames.lastResult).toMatchObject({ kind, won: roll.succeeded });
  });

  it('settles an abort as a loss', () => {
    const done = finish(started(kind), { type: 'MINIGAME_ABORT' });
    expect(done.minigames.lastResult).toMatchObject({ kind, won: false, finalMode: 'ABANDONED' });
    expect(done.minigames.active).toBeNull();
  });

  it('ignores a second start while a run is on screen, and a submit once it is settled', () => {
    const run = started(kind);
    expect(gameReducer(run, { type: 'DEBUG_START_MINIGAME', payload: { kind } })).toBe(run);
    const log = { steps: 1, events: [] };
    const done = finish(run, { type: 'MINIGAME_SUBMIT', payload: { log } });
    expect(gameReducer(done, { type: 'MINIGAME_SUBMIT', payload: { log } })).toBe(done);
  });
});
