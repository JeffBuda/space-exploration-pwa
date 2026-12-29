import { describe, expect, it } from 'vitest';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import { capitalEncounterConfigFor } from '../config';
import { CAPITAL_ENCOUNTER_SIM, makeOrders } from '../sim';
import type { CapitalEncounterSimState, ShipState } from '../types';
import {
  aimedAt,
  dialCap,
  DEFAULT_DRAFT,
  firstOffline,
  inboundAt,
  introLines,
  ordersFor,
  percentOf,
  reactorUsed,
  stakesLine,
  summaryLines,
  systemPercent,
  tellChip,
  toggleDetail,
  togglesSpent,
  turnReport,
} from './encounterView';

type State = CapitalEncounterSimState;
const sim = CAPITAL_ENCOUNTER_SIM;

const config = capitalEncounterConfigFor('view::1', { enemyClass: 2 });
const start = sim.init(config);
const withMine = (patch: Partial<ShipState>): State => ({
  ...start,
  ships: [{ ...start.ships[0], ...patch }, start.ships[1]],
});
const result = (won: boolean, finalMode: string, practice = false): MinigameResult => ({
  kind: 'CAPITAL_ENCOUNTER',
  context: 'test',
  won,
  finalMode,
  ...(practice ? { practice: true as const } : {}),
});

describe('small readings', () => {
  it('names what the capacitors show', () => {
    expect(tellChip(0)).toBe('Quiet');
    expect(tellChip(2)).toBe('Missile-heavy');
    expect(tellChip(3)).toBe('Shield-heavy');
    expect(tellChip(9)).toBe('Quiet');
  });

  it('charges only the switches that are on to the reactor before the dials', () => {
    expect(togglesSpent(makeOrders({ shield: 5, beam: 3 }), config)).toBe(0);
    expect(togglesSpent(makeOrders({ pd: 1, spool: 1, shield: 4 }), config)).toBe(
      config.pdCost + config.spoolCost
    );
  });

  it('reads a switch as its cost, or the reason it cannot be used', () => {
    expect(toggleDetail(3, null, true)).toBe('3 EN');
    expect(toggleDetail(3, null, false)).toBe('no EN');
    expect(toggleDetail(3, 'drive out', true)).toBe('drive out');
  });

  it('keeps percents between 0 and 100 and tolerates an empty whole', () => {
    expect(percentOf(50, 200)).toBe(25);
    expect(percentOf(-5, 100)).toBe(0);
    expect(percentOf(500, 100)).toBe(100);
    expect(percentOf(5, 0)).toBe(0);
  });

  it('reads a system as a percent of a fresh one, and finds the first one to mend', () => {
    expect(systemPercent(start.ships[0], 0, config.player, config)).toBe(100);
    expect(firstOffline(start.ships[0], config.player)).toBe(-1);
    expect(firstOffline(withMine({ sys: [0, 250, 0, 250] }).ships[0], config.player)).toBe(2);
    expect(firstOffline(withMine({ sys: [0, 0, 250, 250] }).ships[0], config.player)).toBe(1);
  });

  it('adds up the reactor, caps a dial by its mounts and aims at the hull when a system is down', () => {
    expect(reactorUsed(makeOrders({ shield: 2, beam: 3, pd: 1, repair: 2 }), config)).toBe(
      2 + 3 + config.pdCost + config.repairCost
    );
    expect(dialCap(3, true)).toBe(6);
    expect(dialCap(3, false)).toBe(0);
    expect(aimedAt(makeOrders({ target: 1 }), start.ships[1])).toBe(1);
    const hurt = { ...start.ships[1], sys: [250, 0, 250, 0] };
    expect(aimedAt(makeOrders({ target: 1 }), hurt)).toBe(4);
  });

  it('counts missiles by owner', () => {
    const flying = { ...start, missiles: [{ owner: 1 as const, target: 4, dmg: 1, eta: 1 }] };
    expect(inboundAt(flying, 1)).toBe(1);
    expect(inboundAt(flying, 0)).toBe(0);
  });
});

describe('orders as the sim will carry them out', () => {
  it('turns the repair switch into the first offline system, or drops it when none is', () => {
    const repair = { ...DEFAULT_DRAFT, repair: 1, beam: 2, missile: 0, shield: 0 };
    expect(ordersFor(repair, config, start).repair).toBe(0);
    const hurt = withMine({ sys: [250, 0, 250, 250] });
    expect(ordersFor(repair, config, hurt).repair).toBe(2);
  });

  it('drops what the reactor cannot pay', () => {
    const greedy = { ...DEFAULT_DRAFT, shield: 6, beam: 6, missile: 4, pd: 1 };
    const orders = ordersFor(greedy, config, start);
    expect(reactorUsed(orders, config)).toBeLessThanOrEqual(10);
  });
});

describe('the turn report', () => {
  it('invites orders before the first turn', () => {
    expect(turnReport(start)).toMatch(/Split the reactor/);
  });

  it('tells what a turn did, including systems lost and repaired', () => {
    const played: State = {
      ...start,
      turn: 3,
      last: {
        ...start.last,
        hullLost: [40, 90],
        downed: [4, 2],
        restored: [1, 0],
        shotDown: [1, 1],
      },
    };
    expect(turnReport(played)).toBe(
      'Turn 3: dealt 90, took 40. Enemy beam out. Your missiles out. Your shields back. 2 missiles shot down.'
    );
  });

  it('counts a single shot-down missile in the singular', () => {
    const played: State = { ...start, turn: 1, last: { ...start.last, shotDown: [1, 0] } };
    expect(turnReport(played)).toBe('Turn 1: dealt 0, took 0. 1 missile shot down.');
  });
});

describe('the screens copy', () => {
  it('words the stakes and the briefing from the config', () => {
    expect(stakesLine(config)).toMatch(/^Win: \d+ credits and salvage\./);
    const [first, second] = introLines(config);
    expect(first).toMatch(/Rocket Barge, tier 1\./);
    expect(second).toContain(`${String(config.turnCap)} turns`);
  });

  it('sums up a win by how it ended and what it paid', () => {
    expect(summaryLines(result(true, 'VICTORY'), { turn: 7 }, config)).toEqual([
      'The Rocket Barge fell in 7 turns.',
      `Bounty ${String(config.enemy.hull > 0 ? 850 : 0)} credits, plus salvage from the wreck.`,
    ]);
    expect(summaryLines(result(true, 'POINTS_WIN'), undefined, config)[0]).toMatch(/on points/);
    expect(summaryLines(result(true, 'ASSIST'), undefined, config)[0]).toBe('The enemy broke off.');
    expect(summaryLines(result(true, 'VICTORY', true), { turn: 3 }, config)[1]).toMatch(/Practice/);
  });

  it('sums up a loss by its ending and its cost', () => {
    expect(summaryLines(result(false, 'DESTROYED'), undefined, config)).toEqual([
      'Your ship was destroyed.',
      'You lost all of your cargo.',
    ]);
    expect(summaryLines(result(false, 'ESCAPED'), undefined, config)[1]).toBe(
      'You lost half of your cargo.'
    );
    expect(summaryLines(result(false, 'ASSIST'), undefined, config)[0]).toMatch(
      /Quark flip failed/
    );
    expect(summaryLines(result(false, 'STRUCK', true), undefined, config)[1]).toMatch(/Practice/);
  });

  it('ignores a final state that is not a played run', () => {
    expect(summaryLines(result(true, 'VICTORY'), 'nope', config)[0]).toBe('The enemy broke off.');
    expect(summaryLines(result(true, 'VICTORY'), { turn: 'x' }, config)[0]).toBe(
      'The enemy broke off.'
    );
  });
});
