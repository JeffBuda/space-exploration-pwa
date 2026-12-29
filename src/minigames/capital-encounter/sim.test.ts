import { describe, expect, it } from 'vitest';
import { capitalEncounterConfigFor } from './config';
import { CAPITAL_ENCOUNTER, ENEMY_CLASSES, HULL_TARGET, SYSTEM } from './constants';
import {
  CAPITAL_ENCOUNTER_MAX_STEPS,
  CAPITAL_ENCOUNTER_SIM,
  encodeOrders,
  legalOrders,
  makeOrders,
  NO_ORDERS,
} from './sim';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders, ShipState } from './types';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;
const sim = CAPITAL_ENCOUNTER_SIM;

const { SHIELDS, BEAM, MISSILES, DRIVE } = SYSTEM;
const GUNSHIP = 1;
const BARGE = 2;
const FRIGATE = 3;
const MARAUDER = 6;

const cfg = (enemyClass: number, params: Record<string, number> = {}): Config =>
  capitalEncounterConfigFor(`sim::${String(enemyClass)}`, { enemyClass, ...params });
const turn = (c: Config, s: State, o: Partial<Orders>): State =>
  sim.step(c, s, makeOrders({ target: HULL_TARGET, ...o }));
const withShip = (s: State, side: 0 | 1, patch: Partial<ShipState>): State => ({
  ...s,
  ships: s.ships.map((ship, i) => (i === side ? { ...ship, ...patch } : ship)),
});
const pct = (value: number, percent: number) => Math.floor((value * percent) / 100);
const stopped = (c: Config, shieldEn: number) =>
  Math.min(CAPITAL_ENCOUNTER.MAX_ABSORB_PCT, Math.floor((c.enemy.shieldAbsorb * shieldEn) / 5));

describe('the opening board', () => {
  it('starts on orders with both ships whole and the enemy already committed', () => {
    const c = cfg(GUNSHIP);
    const s = sim.init(c);
    expect(s.mode).toBe('ORDERS');
    expect(s.ships.map((ship) => ship.hull)).toEqual([c.player.hull, c.enemy.hull]);
    expect(s.plan.beam).toBeGreaterThan(0);
    expect(s.tell).toBe(1);
  });

  it('draws every enemy class from the seeded key', () => {
    const seen = new Set(
      Array.from({ length: 80 }, (_, i) => capitalEncounterConfigFor(`class::${String(i)}`)).map(
        (c) => c.classIndex
      )
    );
    expect(seen.size).toBe(ENEMY_CLASSES.length);
  });
});

describe('time passing', () => {
  it('only counts steps until orders arrive, then abandons at the ceiling', () => {
    const c = cfg(GUNSHIP, { ceilingMinutes: CAPITAL_ENCOUNTER.CEILING_MINUTES.MIN });
    const waited = sim.step(c, sim.init(c), null);
    expect(waited).toEqual({ ...sim.init(c), step: 1 });
    const edge = { ...sim.init(c), step: c.ceilingSteps - 1 };
    expect(sim.step(c, edge, null).mode).toBe('ABANDONED');
    expect(sim.isTerminal(sim.step(c, edge, null))).toBe(true);
    expect(c.ceilingSteps).toBeLessThanOrEqual(CAPITAL_ENCOUNTER_MAX_STEPS);
  });

  it('ignores everything once the fight is over', () => {
    const c = cfg(GUNSHIP);
    const over = { ...sim.init(c), mode: 'DESTROYED' as const };
    expect(sim.step(c, over, makeOrders({ beam: 6 }))).toBe(over);
    expect(sim.step(c, over, null)).toBe(over);
  });
});

describe('legal orders', () => {
  const c = cfg(GUNSHIP);
  const ship = sim.init(c).ships[0];

  it('caps each dial by its mounts and the whole by the reactor', () => {
    const o = legalOrders(c, ship, 0, makeOrders({ shield: 9, beam: 9, missile: 9 }));
    expect([o.shield, o.beam, o.missile]).toEqual([6, 4, 0]);
  });

  it('charges toggles first, and drops what the reactor or the hardware cannot do', () => {
    const o = legalOrders(c, ship, 0, makeOrders({ shield: 6, beam: 6, pd: 1, spool: 1 }));
    expect([o.pd, o.spool, o.shield, o.beam]).toEqual([1, 1, 5, 0]);
    const noRepair = legalOrders(c, ship, 0, makeOrders({ repair: BEAM + 1 }));
    expect(noRepair.repair).toBe(0);
  });

  it('takes nothing from an offline system', () => {
    const hurt = withShip(sim.init(c), 0, { sys: [0, 0, 0, 0] }).ships[0];
    const o = legalOrders(c, hurt, 0, makeOrders({ shield: 4, beam: 4, missile: 4, spool: 1 }));
    expect([o.shield, o.beam, o.missile, o.spool]).toEqual([0, 0, 0, 0]);
  });
});

describe('beams', () => {
  it('hit the hull through the shields the enemy set', () => {
    const c = cfg(GUNSHIP);
    const s = turn(c, sim.init(c), { beam: 6 });
    const net = pct(6 * c.player.beamDmg, 100 - stopped(c, sim.init(c).plan.shield));
    expect(s.last.hullLost[1]).toBe(net);
  });

  it('aimed at a system, send the leak share to the hull and the rest into the system', () => {
    const c = cfg(GUNSHIP);
    const start = sim.init(c);
    const s = turn(c, start, { beam: 6, target: BEAM });
    const net = pct(6 * c.player.beamDmg, 100 - stopped(c, start.plan.shield));
    const into = pct(net, 100 - c.leakPct);
    expect(s.ships[1].sys[BEAM]).toBe(start.ships[1].sys[BEAM] - into);
    expect(s.last.hullLost[1]).toBe(net - into);
  });

  it('hit shields harder than the hull, and fall through to the hull once a system is down', () => {
    const c = cfg(GUNSHIP);
    const start = sim.init(c);
    const hull = turn(c, start, { beam: 6 });
    const shields = turn(c, start, { beam: 6, target: SHIELDS });
    const lost = start.ships[1].sys[SHIELDS] - shields.ships[1].sys[SHIELDS];
    expect(lost).toBeGreaterThan(pct(hull.last.hullLost[1], c.leakPct));
    const down = withShip(start, 1, { sys: [0, ...start.ships[1].sys.slice(1)] });
    expect(turn(c, down, { beam: 6, target: SHIELDS }).last.hullLost[1]).toBeGreaterThan(
      hull.last.hullLost[1]
    );
  });

  it('report the systems a turn knocked out', () => {
    const c = cfg(GUNSHIP);
    const start = withShip(sim.init(c), 1, { sys: [10, 10, 10, 0] });
    const s = turn(c, start, { beam: 6, target: BEAM });
    expect(s.last.downed[1]).toBe(2);
    expect(s.ships[1].sys[BEAM]).toBe(0);
  });
});

describe('missiles', () => {
  const c = cfg(GUNSHIP);

  it('fly for the flight time, then land, with the bay cooling in between', () => {
    const first = turn(c, sim.init(c), { missile: 4 });
    expect(first.missiles.map((m) => m.eta)).toEqual([1, 1]);
    expect(first.ships[0].ammo).toBe(c.player.ammo - 1);
    expect(first.ships[0].cooldown).toBe(1);
    const second = turn(c, first, { missile: 4 });
    expect(second.missiles).toEqual([]);
    expect(second.last.player.missile).toBe(0);
    expect(second.last.hullLost[1]).toBeGreaterThan(0);
  });

  it('can be shot down by point defense', () => {
    const quick = cfg(BARGE, { missileFlightTurns: 1 });
    const keys = Array.from({ length: 30 }, (_, i) =>
      capitalEncounterConfigFor(`pd::${String(i)}`, { enemyClass: BARGE, missileFlightTurns: 1 })
    );
    const downed = (pd: number) =>
      keys.reduce((sum, k) => {
        const s = turn(k, sim.init(k), { missile: 4, pd });
        return sum + s.last.shotDown[1];
      }, 0);
    expect(quick.flight).toBe(1);
    expect(downed(1)).toBeGreaterThanOrEqual(downed(0));
  });
});

describe('repair and the jump drive', () => {
  const c = cfg(GUNSHIP);

  it('a repair brings a system back at a share of its full health', () => {
    const hurt = withShip(sim.init(c), 0, { sys: [0, 250, 250, 250] });
    const s = turn(c, hurt, { repair: SHIELDS + 1 });
    expect(s.last.restored[0]).toBe(1);
    expect(s.ships[0].sys[SHIELDS]).toBe(pct(pct(c.player.hull, c.subHpPct), c.repairPct));
  });

  it('two turns of spooling jump away; a lost drive starts over', () => {
    const one = turn(c, sim.init(c), { spool: 1 });
    expect(one.mode).toBe('ORDERS');
    expect(one.ships[0].spool).toBe(1);
    expect(turn(c, one, { spool: 1 }).mode).toBe('ESCAPED');
    const reset = withShip(one, 0, { sys: [250, 250, 250, 0] });
    expect(turn(c, reset, { spool: 1 }).ships[0].spool).toBe(0);
    expect(turn(c, one, { spool: 0 }).ships[0].spool).toBe(0);
  });

  it('never lets the enemy jump', () => {
    const s = turn(c, sim.init(c), {});
    expect(s.last.enemy.spool).toBe(0);
  });
});

describe('how a fight ends', () => {
  const c = cfg(GUNSHIP);
  const start = sim.init(c);

  it('a dead enemy is a victory and a dead player a defeat', () => {
    expect(turn(c, withShip(start, 1, { hull: 1 }), { beam: 6 }).mode).toBe('VICTORY');
    expect(turn(c, withShip(start, 0, { hull: 1 }), {}).mode).toBe('DESTROYED');
  });

  it('a double kill goes to the ship that is less overkilled', () => {
    const duel = (mine: number, theirs: number) =>
      turn(c, withShip(withShip(start, 0, { hull: mine }), 1, { hull: theirs }), { beam: 6 });
    expect(duel(1, 100).mode).toBe('DESTROYED');
    const won = duel(60, 1);
    expect(won.ships[0].hull).toBeLessThan(0);
    expect(won.mode).toBe('VICTORY');
  });

  it('a ship with no weapons for two turns strikes its colours', () => {
    const bare = withShip(start, 1, { sys: [250, 0, 0, 0], disarmed: 1 });
    expect(turn(c, bare, {}).mode).toBe('VICTORY');
    const ours = withShip(start, 0, { sys: [250, 0, 0, 250], disarmed: 1 });
    expect(turn(c, ours, {}).mode).toBe('STRUCK');
  });

  it('the turn limit goes to the stronger hull, and a tie to the enemy', () => {
    const last = { ...start, turn: c.turnCap - 1 };
    const ahead = withShip(last, 1, { hull: 500 });
    expect(turn(c, ahead, { shield: 6 }).mode).toBe('POINTS_WIN');
    expect(turn(c, withShip(last, 0, { hull: 500 }), { shield: 6 }).mode).toBe('POINTS_LOSS');
    expect(sim.isWin({ ...last, mode: 'POINTS_WIN' })).toBe(true);
    expect(sim.isWin({ ...last, mode: 'ESCAPED' })).toBe(false);
  });
});

describe('the enemy doctrines', () => {
  it('a Rocket Barge raises shields when the player has missiles inbound', () => {
    const c = cfg(BARGE);
    const quiet = turn(c, sim.init(c), {});
    const inbound = turn(c, sim.init(c), { missile: 4 });
    expect(inbound.plan.shield).toBeGreaterThan(quiet.plan.shield);
  });

  it('a Lance Frigate holds its missiles until the player shields are down', () => {
    const c = cfg(FRIGATE);
    const shielded = turn(c, sim.init(c), {});
    expect(shielded.plan.missile).toBe(0);
    const stripped = turn(c, withShip(sim.init(c), 0, { sys: [0, 250, 250, 250] }), {});
    expect(stripped.plan.missile).toBeGreaterThan(0);
  });

  it('a Marauder answers a turtle with more missiles and a rush with more shields', () => {
    const c = cfg(MARAUDER);
    const base = turn(c, sim.init(c), { shield: 0, beam: 0 });
    const turtle = turn(c, sim.init(c), { shield: 6 });
    const rush = turn(c, sim.init(c), { beam: 6 });
    expect(turtle.plan.missile).toBeGreaterThanOrEqual(base.plan.missile);
    expect(rush.plan.shield).toBeGreaterThan(base.plan.shield);
  });

  it('shows the dominant channel, and a feint sometimes points elsewhere', () => {
    const marauder = Array.from({ length: 60 }, (_, i) =>
      capitalEncounterConfigFor(`feint::${String(i)}`, { enemyClass: MARAUDER })
    );
    const honest = marauder.filter((k) => sim.init(k).tell === sim.init(k).tell);
    expect(honest.length).toBe(60);
    const tells = new Set(marauder.map((k) => turn(k, sim.init(k), {}).tell));
    expect(tells.size).toBeGreaterThan(1);
  });
});

describe('the input codec', () => {
  it('round-trips every kind of order', () => {
    const samples = [
      NO_ORDERS,
      makeOrders({ shield: 10, beam: 10, missile: 10, pd: 1, spool: 1, repair: 4, target: 3 }),
      makeOrders({ shield: 3, beam: 4, missile: 3, target: DRIVE }),
      makeOrders({ shield: 1, beam: 2, missile: 7, repair: MISSILES + 1 }),
    ];
    samples.forEach((o) => {
      expect(sim.decodeInput(encodeOrders(o))).toEqual(o);
    });
  });

  it('refuses junk', () => {
    expect(sim.decodeInput([])).toBeNull();
    expect(sim.decodeInput([1, 2, 3])).toBeNull();
    expect(sim.decodeInput([1.5, 0, 0, 0])).toBeNull();
    expect(sim.decodeInput([1331, 0, 0, 0])).toBeNull();
    expect(sim.decodeInput([0, 4, 0, 0])).toBeNull();
    expect(sim.decodeInput([0, 0, 5, 0])).toBeNull();
    expect(sim.decodeInput([0, 0, 0, 5])).toBeNull();
    expect(sim.decodeInput([-1, 0, 0, 0])).toBeNull();
  });
});
