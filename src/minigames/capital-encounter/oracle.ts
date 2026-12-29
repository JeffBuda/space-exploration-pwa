/**
 * The oracle: plays the player's ship with full sight of the enemy's coming orders, one turn
 * ahead. It tries a short menu of sensible orders each turn and keeps the one that leaves the
 * board best. Orders are spaced out in time so an autoplay run can be watched.
 */
import type { PlannedInput } from '@/engine/minigames/bind';
import { CAPITAL_ENCOUNTER, HULL_TARGET, SYSTEM } from './constants';
import { CAPITAL_ENCOUNTER_SIM, canLaunch, makeOrders } from './sim';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from './types';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;
const sim = CAPITAL_ENCOUNTER_SIM;

const { SHIELDS, BEAM, MISSILES } = SYSTEM;
const { REACTOR_EN, ORACLE_SPACING_STEPS } = CAPITAL_ENCOUNTER;
const DECIDED = 100_000;
/** What losing a system is worth, in thousandths of a hull. */
const SYSTEM_WEIGHT = [100, 150, 100] as const;
/** The share of an enemy missile's damage that still lands after point defense and shields, in percent. */
const MISSILE_LANDS_PCT = 65;

const permille = (hull: number, max: number): number => Math.floor((hull * 1000) / max);

/** Worth of a state to the player, in thousandths of a hull. */
function valueOf(c: Config, s: State): number {
  if (s.mode === 'VICTORY' || s.mode === 'POINTS_WIN') return DECIDED;
  if (s.mode !== 'ORDERS') return -DECIDED;
  const [me, foe] = s.ships;
  const lost = (ship: State['ships'][number]) =>
    SYSTEM_WEIGHT.reduce((sum, weight, system) => sum + (ship.sys[system] > 0 ? 0 : weight), 0);
  const flying = (owner: number, max: number) =>
    s.missiles
      .filter((m) => m.owner === owner)
      .reduce((sum, m) => sum + Math.floor((permille(m.dmg, max) * MISSILE_LANDS_PCT) / 100), 0);
  return (
    permille(me.hull, c.player.hull) -
    permille(foe.hull, c.enemy.hull) +
    lost(foe) -
    lost(me) +
    flying(0, c.enemy.hull) -
    flying(1, c.player.hull)
  );
}

const arrivingAt = (s: State): boolean => s.missiles.some((m) => m.owner === 1 && m.eta <= 1);

/** First the power split: how much to shields and to a missile salvo, aimed at the hull. */
function splits(c: Config, s: State): readonly Orders[] {
  const salvos = canLaunch(s.ships[0], c.player) ? [0, 4, 8] : [0];
  return [0, 2, 4, 6].flatMap((shield) =>
    salvos.map((missile) => makeOrders({ shield, beam: REACTOR_EN, missile, target: HULL_TARGET }))
  );
}

/** Then, around the best split: what to aim at, and whether to spend EN on defense or a repair. */
function refinements(s: State, split: Orders): readonly Orders[] {
  const [me, foe] = s.ships;
  const broken = [BEAM, MISSILES, SHIELDS].find((system) => me.sys[system] === 0);
  const aims = [HULL_TARGET, SHIELDS, BEAM, MISSILES].filter(
    (t) => t === HULL_TARGET || foe.sys[t] > 0
  );
  const pds = arrivingAt(s) ? [0, 1] : [0];
  const repairs = broken === undefined ? [0] : [0, broken + 1];
  return pds.flatMap((pd) =>
    repairs.flatMap((repair) => aims.map((target) => makeOrders({ ...split, pd, repair, target })))
  );
}

/** The menu entry that leaves the board best; the earliest wins a tie, and an empty menu holds fire. */
function bestOf(c: Config, s: State, menu: readonly Orders[]): Orders {
  const scored = menu.map((orders) => ({ orders, value: valueOf(c, sim.step(c, s, orders)) }));
  const none = { orders: makeOrders({}), value: -Infinity };
  return scored.reduce((best, next) => (next.value > best.value ? next : best), none).orders;
}

const bestMove = (c: Config, s: State): Orders =>
  bestOf(c, s, refinements(s, bestOf(c, s, splits(c, s))));

interface Played {
  readonly state: State;
  readonly plan: readonly PlannedInput<Orders>[];
}

/** The player's orders, one per turn, that win against the enemy's coming orders. */
export function solveCapitalEncounter(c: Config): readonly PlannedInput<Orders>[] {
  const start: Played = { state: sim.init(c), plan: [] };
  return Array.from({ length: c.turnCap }).reduce<Played>((played) => {
    if (sim.isTerminal(played.state)) return played;
    const step = played.plan.length * ORACLE_SPACING_STEPS;
    const waited = { ...played.state, step };
    const orders = bestMove(c, waited);
    return { state: sim.step(c, waited, orders), plan: [...played.plan, { step, input: orders }] };
  }, start).plan;
}
