import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../gameStateMachine';
import type { GameState } from '../gameStateMachine.types';
import { bindMinigame } from './bind';
import type { MinigameSim, SimState } from './minigame.sim.types';
import { applyOutcome } from './outcome';
import { deepFreeze } from '@/test/deepFreeze';
import type { Effect } from './outcome.types';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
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

  it('raises the capital-ship counter from an absent field', () => {
    expect(base.milestones.capitalShipsDestroyedCount).toBeUndefined();
    const once = apply({ kind: 'MILESTONE', counter: 'capitalShipsDestroyedCount' });
    expect(once.milestones.capitalShipsDestroyedCount).toBe(1);
    const twice = applyOutcome(once, [
      { kind: 'MILESTONE', counter: 'capitalShipsDestroyedCount' },
    ]);
    expect(twice.milestones.capitalShipsDestroyedCount).toBe(2);
  });

  describe('CARGO_LOSS', () => {
    const hold: GameState = { ...base, cargo: { Fe: 10, Au: 3, Ag: 1, Cu: 0 } };
    const lose = (percent: number) => applyOutcome(hold, [{ kind: 'CARGO_LOSS', percent }]);

    it('takes half of every stack, at least one unit from each', () => {
      expect(lose(50).cargo).toEqual({ Fe: 5, Au: 2 });
    });

    it('takes the whole hold at 100 and ignores values past it', () => {
      expect(lose(100).cargo).toEqual({});
      expect(lose(250).cargo).toEqual({});
    });

    it('leaves the state untouched for 0 or less, and tolerates an empty hold', () => {
      expect(lose(0)).toBe(hold);
      expect(lose(-30)).toBe(hold);
      expect(applyOutcome(base, [{ kind: 'CARGO_LOSS', percent: 50 }]).cargo).toEqual({});
    });

    it('does not mutate the cargo it was given', () => {
      const frozen = deepFreeze({ ...hold, cargo: { Fe: 4 } });
      expect(applyOutcome(frozen, [{ kind: 'CARGO_LOSS', percent: 50 }]).cargo).toEqual({ Fe: 2 });
    });
  });

  it('moves energy and credits by a whole number', () => {
    const next = apply({ kind: 'ENERGY', delta: -5.9 }, { kind: 'CREDITS', delta: 12.7 });
    expect(next.currentEnergy).toBe(35);
    expect(next.credits).toBe(62);
  });

  it('ledgers credit effects as OTHER entries that chain to the new balance', () => {
    const next = apply({ kind: 'CREDITS', delta: 12 }, { kind: 'CREDITS', delta: -5 });
    expect(next.financialLedger.map((e) => [e.kind, e.deltaCredits, e.balanceAfter])).toEqual([
      ['OTHER', 12, 62],
      ['OTHER', -5, 57],
    ]);
    expect(next.totalCreditsEarned).toBe(base.totalCreditsEarned + 12);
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

  it('grants cargo units onto existing and new slots, whole numbers only', () => {
    const held = { ...base, cargo: { Fe: 3 } };
    const next = applyOutcome(held, [
      {
        kind: 'CARGO_GRANT',
        items: [
          { symbol: 'Fe', quantity: 2.9 },
          { symbol: 'Au', quantity: 1 },
          { symbol: 'Cu', quantity: 0 },
          { symbol: 'Si', quantity: -4 },
          { symbol: 'Zn', quantity: Number.NaN },
          { symbol: '', quantity: 5 },
        ],
      },
    ]);
    expect(next.cargo).toEqual({ Fe: 5, Au: 1 });
    expect(held.cargo).toEqual({ Fe: 3 });
  });

  it('a grant with nothing valid in it leaves the state untouched', () => {
    const held = { ...base, cargo: { Fe: 3 } };
    expect(
      applyOutcome(held, [
        {
          kind: 'CARGO_GRANT',
          items: [
            { symbol: 'Au', quantity: 0 },
            { symbol: '', quantity: 2 },
          ],
        },
      ])
    ).toBe(held);
  });

  it('marks an unscanned body scanned once, and an already-scanned one not again', () => {
    const atBody = { ...base, selectedBodyId: 'body-1', scannedBodyIds: [] as string[] };
    const marked = applyOutcome(atBody, [{ kind: 'MARK_BODY_SCANNED' }]);
    expect(marked.scannedBodyIds).toEqual(['body-1']);
    expect(applyOutcome(marked, [{ kind: 'MARK_BODY_SCANNED' }])).toBe(marked);
  });

  it('discovers granted elements once, and ignores unknown symbols', () => {
    const next = applyOutcome(base, [
      { kind: 'MARK_DISCOVERED', symbols: ['Fe', 'Au', 'Fe', 'Xx'] },
    ]);
    expect(next.discoveredElementIds).toEqual(
      expect.arrayContaining([...new Set([...base.discoveredElementIds, 26, 79])])
    );
    expect(new Set(next.discoveredElementIds).size).toBe(next.discoveredElementIds.length);
    expect(applyOutcome(next, [{ kind: 'MARK_DISCOVERED', symbols: ['Fe'] }])).toBe(next);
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

describe('the Lander declares its outcomes', () => {
  const orbit = (): GameState => {
    const [systemId, bodies] = Object.entries(base.universeBodies).find(([, list]) =>
      list.some((body) => body.minableElements.length > 0)
    ) ?? ['', []];
    const body = bodies.find((candidate) => candidate.minableElements.length > 0);
    return {
      ...base,
      currentLocationId: systemId,
      selectedBodyId: body?.id ?? null,
      gamePhase: 'MINIGAME',
      miningElement: null,
    };
  };

  it('wins onto the surface, raises the landing count and starts mining', () => {
    const won = LANDER_BINDING.onWin(orbit());
    expect(won.gamePhase).toBe('LANDED_MINING');
    expect(won.milestones.safeLandingsCount).toBe(base.milestones.safeLandingsCount + 1);
    expect(won.miningElement).not.toBeNull();
  });

  it('loses back to orbit and pays the failure cost in energy', () => {
    const lost = LANDER_BINDING.onLose(orbit());
    expect(lost.gamePhase).toBe('ORBITING_BODY');
    expect(base.currentEnergy - lost.currentEnergy).toBe(5);
  });

  it('never drops energy below 0', () => {
    const none = { ...orbit(), selectedBodyId: null, currentEnergy: 3 };
    expect(LANDER_BINDING.onLose(none).currentEnergy).toBe(0);
    expect(
      applyOutcome({ ...none, currentEnergy: 40 }, [{ kind: 'ENERGY', delta: -7 }]).currentEnergy
    ).toBe(33);
  });

  it('does not start mining when it is not landed or the body has nothing to mine', () => {
    const orbiting = { ...orbit(), gamePhase: 'ORBITING_BODY' as const };
    expect(applyOutcome(orbiting, [{ kind: 'DEFAULT_MINING_ELEMENT' }]).miningElement).toBeNull();
  });
});

describe('a game that writes its ending by hand', () => {
  interface Tick extends SimState {
    readonly mode: 'RUN' | 'DONE';
  }
  const sim: MinigameSim<null, Tick, number> = {
    maxSteps: 1,
    inputBudget: { maxEvents: 1, arity: 1 },
    transitions: [],
    init: () => ({ mode: 'RUN', step: 0 }),
    step: (_config, state) => ({ mode: 'DONE', step: state.step + 1 }),
    isTerminal: (state) => state.mode === 'DONE',
    isWin: (state) => state.mode === 'DONE',
    decodeInput: () => null,
    encodeInput: () => [],
  };
  const common = {
    kind: 'SIGNAL_JAMMER',
    phase: 'MINIGAME',
    assistThreshold: 50,
    archetype: 'ACTIVITY',
    simRevision: 1,
    triggers: [],
    traits: { cadence: 'IDLE', onBody: false, routeLocked: false, inTransitFamily: false },
    sim,
    params: [],
    configFor: () => null,
    solve: () => [],
  } as const;

  it('runs the onWin and onLose it was given', () => {
    const bound = bindMinigame({
      ...common,
      onWin: (state) => ({ ...state, credits: state.credits + 1 }),
      onLose: (state) => ({ ...state, credits: 0 }),
    });
    expect(bound.onWin(base).credits).toBe(base.credits + 1);
    expect(bound.onLose(base).credits).toBe(0);
  });

  it('owns the reserved assist threshold param, replacing a game-declared one', () => {
    const bound = bindMinigame({
      ...common,
      outcomes: { win: [], lose: [] },
      params: [
        {
          id: 'assistThresholdPercent',
          label: 'Impostor',
          unit: '%',
          min: 1,
          max: 100,
          default: 10,
          effect: 'e',
        },
      ],
    });
    const specs = bound.params.filter((spec) => spec.id === 'assistThresholdPercent');
    expect(specs).toHaveLength(1);
    expect(specs[0].label).toBe('Flip a Quark threshold');
    expect(bound.assistThreshold).toBe(50);
    expect(bound.defaultParams.assistThresholdPercent).toBe(50);
    const roll = bound.assistRoll('k');
    expect(bound.assistRoll('k', { params: { assistThresholdPercent: 100 } })).toEqual({
      roll: roll.roll,
      threshold: 100,
      succeeded: roll.roll >= 100,
    });
  });

  it('runs the effects it declared, and a presentation passes through', () => {
    const bound = bindMinigame({
      ...common,
      outcomes: { win: [{ kind: 'CREDITS', delta: 5 }], lose: [] },
      presentation: { title: 'Fake' },
    });
    expect(bound.onWin(base).credits).toBe(base.credits + 5);
    expect(bound.onLose(base)).toBe(base);
    expect(bound.presentation?.title).toBe('Fake');
  });
});
