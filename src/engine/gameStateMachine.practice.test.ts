import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import { roomPhaseOfId } from './phaseTraits';
import { gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';
import { FREE_FALL_LOG } from '@/test/lander';

const BASE = createInitialGameState('practice-seed');
const SOL_BODY = Object.values(BASE.universeBodies)[0]?.[0];

const withEconomy = (state: GameState): GameState => ({
  ...state,
  credits: 120,
  currentEnergy: 60,
  cargo: { Fe: 3 },
});
const inTransit = withEconomy({
  ...BASE,
  gamePhase: 'IN_TRANSIT',
  activeHop: { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 60, energyCost: 5 },
});
const orbiting = withEconomy({
  ...BASE,
  gamePhase: 'ORBITING_BODY',
  selectedBodyId: SOL_BODY?.id ?? null,
});

const ack = (state: GameState): GameState =>
  gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

type Kind = 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER';
/** A rejected `DEBUG_*` action changes nothing but the debug-command flag. */
const flagged = (state: GameState): GameState => ({
  ...state,
  debug: { ...state.debug, commandUsed: true },
});

const start = (state: GameState, kind: Kind, practice?: boolean) =>
  gameReducer(state, { type: 'DEBUG_START_MINIGAME', payload: { kind, practice } });

/** Everything the economy and the world keep, which a practice run must leave exactly as it was. */
const economyOf = (state: GameState) => ({
  credits: state.credits,
  currentEnergy: state.currentEnergy,
  cargo: state.cargo,
  milestones: state.milestones,
  attempts: state.minigames.attempts,
  miningElement: state.miningElement,
  activeHop: state.activeHop,
  selectedBodyId: state.selectedBodyId,
  gamePhase: state.gamePhase,
});

function winningLog(state: GameState) {
  const { active } = state.minigames;
  if (!active) throw new Error('no active run');
  return MINIGAME_DEFS[active.kind].solve(active.key, active);
}

describe('a practice run', () => {
  it('is the default, and marks the run with the phase it started from', () => {
    const practice = start(inTransit, 'SIGNAL_JAMMER');
    expect(practice.gamePhase).toBe('MINIGAME');
    expect(practice.minigames.active?.practice).toEqual({ origin: 'IN_TRANSIT' });
    expect(start(inTransit, 'SIGNAL_JAMMER', true).minigames.active?.practice).toBeDefined();
  });

  it('starts from any phase, even where a live run could not', () => {
    const hub = start(withEconomy(BASE), 'MINING_PROBE_LANDER');
    expect(hub.minigames.active?.kind).toBe('MINING_PROBE_LANDER');
    expect(start(withEconomy(BASE), 'MINING_PROBE_LANDER', false)).toEqual(
      flagged(withEconomy(BASE))
    );
  });

  it('burns no attempt', () => {
    expect(start(inTransit, 'SIGNAL_JAMMER').minigames.attempts).toEqual({});
    expect(start(inTransit, 'SIGNAL_JAMMER', false).minigames.attempts).not.toEqual({});
  });

  it.each([
    [
      'a win',
      (state: GameState) => ({
        type: 'MINIGAME_SUBMIT' as const,
        payload: { log: winningLog(state) },
      }),
    ],
    ['a loss', () => ({ type: 'MINIGAME_SUBMIT' as const, payload: { log: FREE_FALL_LOG } })],
    ['an abort', () => ({ type: 'MINIGAME_ABORT' as const })],
    ['a d100', () => ({ type: 'MINIGAME_ASSIST' as const })],
  ])('changes no economy field on %s, and restores the phase', (_name, endWith) => {
    for (const [from, kind] of [
      [inTransit, 'SIGNAL_JAMMER'],
      [orbiting, 'MINING_PROBE_LANDER'],
    ] as const) {
      const live = start(from, kind);
      const held = gameReducer(live, endWith(live));
      expect(held.gamePhase).toBe('MINIGAME');
      const ended = ack(held);
      expect(economyOf(ended)).toEqual(economyOf(from));
      expect(ended.minigames.active).toBeNull();
      expect(ended.minigames.lastResult?.practice).toBe(true);
    }
  });

  it('judges exactly as a live run on the same key does', () => {
    for (const [from, kind] of [
      [inTransit, 'SIGNAL_JAMMER'],
      [orbiting, 'MINING_PROBE_LANDER'],
    ] as const) {
      const practice = start(from, kind);
      const live = start(from, kind, false);
      expect(practice.minigames.active?.key).toBe(live.minigames.active?.key);
      const log = winningLog(practice);
      const a = ack(gameReducer(practice, { type: 'MINIGAME_SUBMIT', payload: { log } }));
      const b = ack(gameReducer(live, { type: 'MINIGAME_SUBMIT', payload: { log } }));
      expect(a.minigames.lastResult?.won).toBe(true);
      expect(a.minigames.lastResult?.won).toBe(b.minigames.lastResult?.won);
      expect(a.minigames.lastResult?.finalMode).toBe(b.minigames.lastResult?.finalMode);
    }
  });

  it('leaves the live game as it was: a live run after a practice run gets the same key', () => {
    const practice = start(orbiting, 'MINING_PROBE_LANDER');
    const back = ack(gameReducer(practice, { type: 'MINIGAME_ABORT' }));
    const live = start(back, 'MINING_PROBE_LANDER', false);
    expect(live.minigames.active?.key).toBe(practice.minigames.active?.key);
    expect(live.minigames.attempts).not.toEqual({});
  });

  it('goes to the system hub when the origin it carries is not a phase', () => {
    const live = start(inTransit, 'SIGNAL_JAMMER');
    const odd: GameState = {
      ...live,
      minigames: {
        ...live.minigames,
        active: live.minigames.active && {
          ...live.minigames.active,
          practice: { origin: 'MINIGAME' },
        },
      },
    };
    expect(ack(gameReducer(odd, { type: 'MINIGAME_ABORT' })).gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('does not start while a run is active or the ship is on a minigame screen', () => {
    const practice = start(inTransit, 'SIGNAL_JAMMER');
    expect(start(practice, 'SIGNAL_JAMMER')).toBe(practice);
    expect(
      start({ ...practice, minigames: { ...practice.minigames, active: null } }, 'SIGNAL_JAMMER')
    ).toEqual({ ...practice, minigames: { ...practice.minigames, active: null } });
  });

  it('ignores a kind the registry does not know', () => {
    const empty = { type: 'DEBUG_START_MINIGAME', payload: { kind: 'NOPE' } } as never;
    expect(gameReducer(inTransit, empty)).toEqual(flagged(inTransit));
  });
});

describe('roomPhaseOfId', () => {
  it('names a phase, and nothing for MINIGAME or an unknown id', () => {
    expect(roomPhaseOfId('IN_TRANSIT')).toBe('IN_TRANSIT');
    expect(roomPhaseOfId('MINIGAME')).toBeUndefined();
    expect(roomPhaseOfId('NOPE')).toBeUndefined();
  });
});
