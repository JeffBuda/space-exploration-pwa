import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { marketAt } from '@/engine/portMarkets';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { ELEMENTS } from '@/lib/elements';
import { cargoSnagConfigFor } from './config';
import { CARGO_SNAG_BINDING } from './def';
import { CARGO_SNAG_MAX_STEPS } from './sim';

/** A ship docked at the spaceport, with credits and one cargo slot to measure grants against. */
function atPort(seed = 'cargo-snag-def-seed'): GameState {
  return {
    ...createInitialGameState(seed),
    gamePhase: 'SPACEPORT_WELCOME',
    credits: 120,
    cargo: { Fe: 3 },
  };
}

const startLive = (state: GameState): GameState =>
  gameReducer(state, { type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } });

function activeOf(state: GameState) {
  const active = state.minigames.active;
  if (!active) throw new Error('expected an active minigame run');
  return active;
}

const submitWin = (state: GameState): GameState => {
  const active = activeOf(state);
  const held = gameReducer(state, {
    type: 'MINIGAME_SUBMIT',
    payload: { log: CARGO_SNAG_BINDING.solve(active.key, active) },
  });
  return gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
};

const atomicOf = (symbol: string): number =>
  ELEMENTS.find((element) => element.symbol === symbol)?.atomicNumber ?? -1;

describe('Cargo Snag live start', () => {
  it('starts a live run at the spaceport, counting attempts against the port', () => {
    const port = atPort();
    const started = startLive(port);
    const active = activeOf(started);
    expect(started.gamePhase).toBe('MINIGAME');
    expect(active.kind).toBe('CARGO_SNAG');
    expect(active.practice).toBeUndefined();
    expect(active.subject).toBe(port.currentLocationId);
    const listedSymbols = Object.keys(marketAt(port.portMarkets, port.currentLocationId).prices);
    expect(active.course).toEqual({
      portId: port.currentLocationId,
      listedSymbols: listedSymbols.join(','),
    });
    expect(started.minigames.attempts).toEqual({
      [`CARGO_SNAG::${port.currentLocationId}`]: 1,
    });
  });

  it('does not start away from the spaceport, nor over a run already live', () => {
    const hub: GameState = { ...atPort(), gamePhase: 'STAR_SYSTEM_HUB' };
    expect(startLive(hub)).toBe(hub);
    const started = startLive(atPort());
    expect(startLive(started)).toBe(started);
  });
});

describe('Cargo Snag endings', () => {
  it('a played win grants 1 unit of the matched element, discovers it, and returns to the port', () => {
    const port = atPort();
    const started = startLive(port);
    const config = cargoSnagConfigFor(
      activeOf(started).key,
      activeOf(started).params,
      activeOf(started).course
    );
    const won = submitWin(started);
    const symbol = config.elements[0]?.symbol ?? '';
    expect(won.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(won.cargo[symbol]).toBe((port.cargo[symbol] ?? 0) + 1);
    expect(won.discoveredElementIds).toContain(atomicOf(symbol));
    expect(won.credits).toBe(port.credits);
  });

  it('grants the element the player actually matched, not the seeded first one', () => {
    const port = atPort();
    const started = startLive(port);
    const active = activeOf(started);
    const config = cargoSnagConfigFor(active.key, active.params, active.course);
    const target = config.elements[3];
    if (!target) throw new Error('expected a fourth element in the layout');
    const spacing = Math.ceil(MINIGAME.STEPS_PER_SECOND / MINIGAME.MAX_INPUTS_PER_SECOND);
    const bays = config.tiles.flatMap((tile, bay) =>
      tile.kind === 'ELEMENT' && tile.elementIndex === 3 ? [bay] : []
    );
    const log = {
      steps: 600,
      events: bays.map((bay, index) => ({ step: index * spacing, input: [bay] })),
    };
    const won = gameReducer(gameReducer(started, { type: 'MINIGAME_SUBMIT', payload: { log } }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(won.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(won.cargo[target.symbol]).toBe((port.cargo[target.symbol] ?? 0) + 1);
    expect(won.discoveredElementIds).toContain(atomicOf(target.symbol));
  });

  it('scales the grant with a tuned target: three triplets grant three elements', () => {
    const tuned: GameState = {
      ...atPort(),
      debug: {
        minigameTuning: { CARGO_SNAG: { targetTriplets: 3 } },
        tuned: true,
        commandUsed: true,
      },
    };
    const started = startLive(tuned);
    const config = cargoSnagConfigFor(
      activeOf(started).key,
      activeOf(started).params,
      activeOf(started).course
    );
    const won = submitWin(started);
    for (const element of config.elements.slice(0, 3)) {
      expect(won.cargo[element.symbol]).toBe((tuned.cargo[element.symbol] ?? 0) + 1);
    }
  });

  it('a d100 assist win grants the seeded first triplet and returns to the port', () => {
    let port = atPort('assist-0');
    let started = startLive(port);
    for (
      let attempt = 1;
      !CARGO_SNAG_BINDING.assistRoll(activeOf(started).key).succeeded;
      attempt += 1
    ) {
      if (attempt > 60) throw new Error('no assist-winning seed found');
      port = atPort(`assist-${attempt}`);
      started = startLive(port);
    }
    const config = cargoSnagConfigFor(
      activeOf(started).key,
      activeOf(started).params,
      activeOf(started).course
    );
    const symbol = config.elements[0]?.symbol ?? '';
    const settled = gameReducer(gameReducer(started, { type: 'MINIGAME_ASSIST' }), {
      type: 'MINIGAME_ACKNOWLEDGE_RESULT',
    });
    expect(settled.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(settled.cargo[symbol]).toBe((port.cargo[symbol] ?? 0) + 1);
    expect(settled.discoveredElementIds).toContain(atomicOf(symbol));
  });

  it('a timeout grants nothing, pays no credits, and returns to the port', () => {
    const port = atPort();
    const started = startLive(port);
    const lost = gameReducer(
      gameReducer(started, {
        type: 'MINIGAME_SUBMIT',
        payload: { log: { steps: CARGO_SNAG_MAX_STEPS, events: [] } },
      }),
      { type: 'MINIGAME_ACKNOWLEDGE_RESULT' }
    );
    expect(lost.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(lost.cargo).toEqual(port.cargo);
    expect(lost.credits).toBe(port.credits);
    expect(lost.discoveredElementIds).toEqual(port.discoveredElementIds);
  });

  it('an ending without run facts grants nothing but still returns to the port', () => {
    const port = atPort();
    const settled = CARGO_SNAG_BINDING.onWin(port);
    expect(settled.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(settled.cargo).toEqual(port.cargo);
  });

  it('a junk final state falls back to the seeded first triplet', () => {
    const port = atPort();
    const symbol = cargoSnagConfigFor('junk-final').elements[0]?.symbol ?? '';
    for (const finalState of [{ locked: 'nope' }, { locked: [1.5] }, 'no-state', { other: 1 }]) {
      const settled = CARGO_SNAG_BINDING.onWin(port, { key: 'junk-final', finalState });
      expect(settled.cargo[symbol]).toBe((port.cargo[symbol] ?? 0) + 1);
    }
  });

  it('skips locked indices the layout does not have, and grants the rest', () => {
    const port = atPort();
    const symbol = cargoSnagConfigFor('sparse-final').elements[0]?.symbol ?? '';
    const settled = CARGO_SNAG_BINDING.onWin(port, {
      key: 'sparse-final',
      finalState: { locked: [99, 0] },
    });
    expect(settled.cargo[symbol]).toBe((port.cargo[symbol] ?? 0) + 1);
    expect(Object.values(settled.cargo).reduce((sum, qty) => sum + qty, 0)).toBe(
      Object.values(port.cargo).reduce((sum, qty) => sum + qty, 0) + 1
    );
  });

  it('a played final state with nothing locked grants nothing', () => {
    const port = atPort();
    const settled = CARGO_SNAG_BINDING.onWin(port, {
      key: 'empty-final',
      finalState: { locked: [] },
    });
    expect(settled.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(settled.cargo).toEqual(port.cargo);
  });

  it('a practice win from the hub grants nothing and returns to the hub', () => {
    const hub: GameState = { ...atPort(), gamePhase: 'STAR_SYSTEM_HUB' };
    const started = gameReducer(hub, {
      type: 'DEBUG_START_MINIGAME',
      payload: { kind: 'CARGO_SNAG' },
    });
    const settled = submitWin(started);
    expect(settled.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(settled.cargo).toEqual(hub.cargo);
    expect(settled.credits).toBe(hub.credits);
  });
});
