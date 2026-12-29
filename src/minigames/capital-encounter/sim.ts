/**
 * Capital Encounter as an extended state machine. The mode is ORDERS until the fight ends: a
 * step with no input only lets thinking time pass (and ends a walked-away run), and a step
 * with orders resolves one whole turn for both ships at once. The enemy decides its orders
 * from the board before the player commits, so it never reacts to the orders being given.
 * Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import { drawBelow, rngSeed } from '@/minigames/kit/rng32';
import { CAPITAL_ENCOUNTER, HULL_TARGET, SYSTEM, SYSTEM_BITS, TELL } from './constants';
import type {
  CapitalEncounterConfig,
  CapitalEncounterMode,
  CapitalEncounterSimState,
  Missile,
  Orders,
  ShipLoadout,
  ShipState,
  Side,
} from './types';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN, EN_PER_MOUNT, MAX_ABSORB_PCT, REPAIR_MIN_HULL_PCT } = CAPITAL_ENCOUNTER;
const { SHIELDS, BEAM, MISSILES, DRIVE } = SYSTEM;
const SIDES: readonly Side[] = [0, 1];

/** The longest any run can last: the walk-away limit at its largest. */
export const CAPITAL_ENCOUNTER_MAX_STEPS =
  CAPITAL_ENCOUNTER.CEILING_MINUTES.MAX * 60 * MINIGAME.STEPS_PER_SECOND;

/** An order is at most one input per turn; the budget only has to cover the contract's worst-case stream. */
const MAX_EVENTS = Math.ceil(
  CAPITAL_ENCOUNTER_MAX_STEPS /
    Math.ceil(MINIGAME.STEPS_PER_SECOND / MINIGAME.MAX_INPUTS_PER_SECOND)
);

const pct = (value: number, percent: number): number => Math.floor((value * percent) / 100);
const setAt = <T>(list: readonly T[], index: number, value: T): readonly T[] =>
  list.map((item, i) => (i === index ? value : item));
const loadoutOf = (c: Config, side: Side): ShipLoadout => (side === 0 ? c.player : c.enemy);
const foeOf = (side: Side): Side => (side === 0 ? 1 : 0);

export const NO_ORDERS: Orders = {
  shield: 0,
  beam: 0,
  missile: 0,
  pd: 0,
  spool: 0,
  repair: 0,
  target: HULL_TARGET,
};
/** Orders with every field set, so two equal orders always compare equal as data. */
export const makeOrders = (parts: Partial<Orders>): Orders => ({ ...NO_ORDERS, ...parts });

export const canLaunch = (ship: ShipState, L: ShipLoadout): boolean =>
  ship.sys[MISSILES] > 0 && L.launchers > 0 && ship.ammo > 0 && ship.cooldown === 0;

/** The toggles a reactor can pay for, point defense first and repair last. */
function affordableToggles(c: Config, ship: ShipState, L: ShipLoadout, o: Orders) {
  const pd = o.pd === 1 && L.pdShots > 0 && c.pdCost <= REACTOR_EN ? 1 : 0;
  const drive = L.drive === 1 && ship.sys[DRIVE] > 0;
  const spool = o.spool === 1 && drive && pd * c.pdCost + c.spoolCost <= REACTOR_EN ? 1 : 0;
  const spent = pd * c.pdCost + spool * c.spoolCost;
  const system = o.repair - 1;
  const mendable = o.repair > 0 && ship.sys[system] === 0 && (system !== DRIVE || L.drive === 1);
  const repair = mendable && spent + c.repairCost <= REACTOR_EN ? o.repair : 0;
  return { pd, spool, repair, free: REACTOR_EN - spent - (repair > 0 ? c.repairCost : 0) };
}

/** What a ship can really do with `o`: offline systems and over-budget EN are dropped. */
export function legalOrders(c: Config, ship: ShipState, side: Side, o: Orders): Orders {
  const L = loadoutOf(c, side);
  const { pd, spool, repair, free } = affordableToggles(c, ship, L, o);
  const cap = (mounts: number, online: boolean, want: number, room: number): number =>
    online ? Math.max(0, Math.min(want, mounts * EN_PER_MOUNT, room)) : 0;
  const shield = cap(L.shieldGens, ship.sys[SHIELDS] > 0, o.shield, free);
  const beam = cap(L.beamMounts, ship.sys[BEAM] > 0, o.beam, free - shield);
  const missile = cap(L.launchers, canLaunch(ship, L), o.missile, free - shield - beam);
  return makeOrders({ shield, beam, missile, pd, spool, repair, target: o.target });
}

interface Hit {
  readonly target: number;
  readonly hull: number;
  readonly sys: number;
}

/** Damage a shot does to `def`, after shields: a system shot sends the leak share to the hull. */
function hitOf(c: Config, def: ShipState, side: Side, target: number, dmg: number, beam: boolean) {
  const aimed = target < HULL_TARGET && def.sys[target] > 0 ? target : HULL_TARGET;
  const raw = beam && aimed === SHIELDS ? pct(dmg, c.beamShieldPct) : dmg;
  const stopped =
    def.sys[SHIELDS] > 0
      ? Math.min(MAX_ABSORB_PCT, Math.floor((loadoutOf(c, side).shieldAbsorb * def.shieldEn) / 5))
      : 0;
  const net = pct(raw, 100 - (beam ? stopped : pct(stopped, 100 - c.bypassPct)));
  const sys = aimed === HULL_TARGET ? 0 : pct(net, 100 - c.leakPct);
  return { target: aimed, hull: net - sys, sys };
}

const takeHit = (ship: ShipState, hit: Hit | null): ShipState =>
  hit === null
    ? ship
    : {
        ...ship,
        hull: ship.hull - hit.hull,
        sys:
          hit.sys > 0
            ? setAt(ship.sys, hit.target, Math.max(0, ship.sys[hit.target] - hit.sys))
            : ship.sys,
      };

/** The missiles one launch sends: the EN split over the launchers that are used, one missile each. */
function salvo(c: Config, side: Side, o: Orders): readonly Missile[] {
  const L = loadoutOf(c, side);
  const count = Math.min(L.launchers, o.missile);
  return Array.from({ length: count }, (_, i) => ({
    owner: side,
    target: o.target,
    dmg: (Math.floor(o.missile / count) + (i < o.missile % count ? 1 : 0)) * L.missileDmg,
    eta: c.flight,
  }));
}

interface Volley {
  readonly ships: readonly ShipState[];
  readonly rng: number;
  readonly shotDown: readonly number[];
  readonly engaged: readonly number[];
}

/** One missile arrives: point defense may shoot it down, else it hits. */
function land(c: Config, orders: readonly Orders[], volley: Volley, m: Missile): Volley {
  const side = foeOf(m.owner);
  const ship = volley.ships[side];
  const L = loadoutOf(c, side);
  const active = orders[side].pd === 1 && volley.engaged[side] < L.pdShots ? c.pdActivePct : 0;
  const chance = Math.min(95, pct(L.pdPassive, ship.sys[SHIELDS] > 0 ? 100 : 50) + active);
  const draw = chance > 0 ? drawBelow(volley.rng, 100) : { state: volley.rng, value: 100 };
  const engaged = setAt(volley.engaged, side, volley.engaged[side] + (active > 0 ? 1 : 0));
  if (draw.value < chance) {
    const shotDown = setAt(volley.shotDown, side, volley.shotDown[side] + 1);
    return { ships: volley.ships, rng: draw.state, shotDown, engaged };
  }
  const hit = hitOf(c, ship, side, m.target, m.dmg, false);
  const ships = setAt(volley.ships, side, takeHit(ship, hit));
  return { ships, rng: draw.state, shotDown: volley.shotDown, engaged };
}

/** End-of-turn upkeep: repairs land, bays cool, the drive charges, and a ship with no weapons is counted. */
function settle(c: Config, ship: ShipState, side: Side, o: Orders, flying: readonly Missile[]) {
  const L = loadoutOf(c, side);
  const launched = o.missile > 0;
  const sys =
    o.repair > 0
      ? setAt(ship.sys, o.repair - 1, pct(pct(L.hull, c.subHpPct), c.repairPct))
      : ship.sys;
  const ammo = ship.ammo - (launched ? 1 : 0);
  const armed =
    (sys[BEAM] > 0 && L.beamMounts > 0) ||
    (sys[MISSILES] > 0 && L.launchers > 0 && ammo > 0) ||
    flying.some((m) => m.owner === side);
  return {
    ...ship,
    sys,
    ammo,
    cooldown: launched ? L.cooldown : Math.max(0, ship.cooldown - 1),
    spool: o.spool === 1 && sys[DRIVE] > 0 ? ship.spool + 1 : 0,
    disarmed: armed ? 0 : ship.disarmed + 1,
  };
}

/** A bit per system whose online state changed to `nowUp` between two states of one ship. */
const shifted = (before: ShipState, after: ShipState, nowUp: boolean): number =>
  before.sys.reduce(
    (mask, hp, i) =>
      hp > 0 !== nowUp && after.sys[i] > 0 === nowUp ? mask + SYSTEM_BITS[i] : mask,
    0
  );

function modeAfter(
  c: Config,
  ships: readonly ShipState[],
  turn: number,
  jumped: boolean
): CapitalEncounterMode {
  const [p, e] = ships;
  if (p.hull <= 0 || e.hull <= 0) {
    return e.hull <= 0 && (p.hull > 0 || e.hull < p.hull) ? 'VICTORY' : 'DESTROYED';
  }
  if (jumped) return 'ESCAPED';
  if (p.disarmed >= c.surrenderTurns) return 'STRUCK';
  if (e.disarmed >= c.surrenderTurns) return 'VICTORY';
  if (turn < c.turnCap) return 'ORDERS';
  return p.hull * c.enemy.hull > e.hull * c.player.hull ? 'POINTS_WIN' : 'POINTS_LOSS';
}

/** The channel with the most EN, or none when two tie: what the enemy's capacitors show. */
function dominant(o: Orders): number {
  const top = Math.max(o.shield, o.beam, o.missile);
  const leaders = [o.beam, o.missile, o.shield]
    .map((en, i) => (en === top ? i + 1 : 0))
    .filter((n) => n > 0);
  return top > 0 && leaders.length === 1 ? leaders[0] : TELL.NONE;
}

/** The enemy's orders from the public board: a generic reading of its doctrine. */
function planOrders(c: Config, s: State): Orders {
  const D = c.doctrine;
  const L = c.enemy;
  const [foe, me] = s.ships;
  const arriving = s.missiles.some((m) => m.owner === 0 && m.eta <= 1);
  const mounts = [L.shieldGens, L.beamMounts, L.launchers];
  const broken = [BEAM, MISSILES, SHIELDS].find((sys) => me.sys[sys] === 0 && mounts[sys] > 0);
  const healthy = me.hull * 100 >= L.hull * REPAIR_MIN_HULL_PCT;
  const repair = broken !== undefined && healthy ? broken + 1 : 0;
  const pd = D.pdOnArrival === 1 && arriving ? 1 : 0;
  const free = REACTOR_EN - pd * c.pdCost - (repair > 0 ? c.repairCost : 0);
  const open = D.missileGate < 0 || foe.sys[D.missileGate] === 0;
  const turtled = D.adaptive === 1 && s.last.player.shield >= 4;
  const rushed = D.adaptive === 1 && s.last.player.beam >= 5;
  const want = D.missileEn + (turtled ? 2 : 0);
  const missile = canLaunch(me, L) && open ? Math.min(want, L.launchers * EN_PER_MOUNT, free) : 0;
  const quiet = D.shield + (rushed ? 2 : 0);
  const room = Math.max(0, free - missile);
  const shield = me.sys[SHIELDS] > 0 ? Math.min(arriving ? D.spike : quiet, room) : 0;
  const beam = me.sys[BEAM] > 0 ? Math.min(L.beamMounts * EN_PER_MOUNT, room - shield) : 0;
  const target = D.targets.find((t) => t === HULL_TARGET || foe.sys[t] > 0) ?? HULL_TARGET;
  return makeOrders({ shield, beam, missile, pd, repair, target });
}

/** Decides the enemy's next orders and what its capacitors show. */
function withPlan(c: Config, s: State): State {
  const plan = legalOrders(c, s.ships[1], 1, planOrders(c, s));
  const draw = c.doctrine.feintPct > 0 ? drawBelow(s.rng, 100) : { state: s.rng, value: 100 };
  const real = dominant(plan);
  const tell = draw.value < c.doctrine.feintPct ? (real % 3) + 1 : real;
  return { ...s, plan, rng: draw.state, tell };
}

function resolveTurn(c: Config, s: State, given: Orders): State {
  const eff = SIDES.map((side) => legalOrders(c, s.ships[side], side, side === 0 ? given : s.plan));
  const braced = s.ships.map((ship, side) => ({ ...ship, shieldEn: eff[side].shield }));
  const beamHit = (side: Side): Hit | null =>
    eff[side].beam > 0
      ? hitOf(
          c,
          braced[foeOf(side)],
          foeOf(side),
          eff[side].target,
          eff[side].beam * loadoutOf(c, side).beamDmg,
          true
        )
      : null;
  const hits = SIDES.map(beamHit);
  const struck = SIDES.map((side) => takeHit(braced[side], hits[foeOf(side)]));
  const flying = [...s.missiles, ...salvo(c, 0, eff[0]), ...salvo(c, 1, eff[1])];
  const start: Volley = { ships: struck, rng: s.rng, shotDown: [0, 0], engaged: [0, 0] };
  const volley = flying.filter((m) => m.eta <= 1).reduce((v, m) => land(c, eff, v, m), start);
  const missiles = flying.filter((m) => m.eta > 1).map((m) => ({ ...m, eta: m.eta - 1 }));
  const ships = SIDES.map((side) => settle(c, volley.ships[side], side, eff[side], missiles));
  const turn = s.turn + 1;
  const jumped = ships[0].hull > 0 && ships[0].spool >= c.spoolTurns && eff[0].spool === 1;
  const mode = modeAfter(c, ships, turn, jumped);
  const last = {
    player: eff[0],
    enemy: eff[1],
    shotDown: volley.shotDown,
    hullLost: ships.map((ship, side) => s.ships[side].hull - ship.hull),
    downed: ships.map((ship, side) => shifted(s.ships[side], ship, false)),
    restored: ships.map((ship, side) => shifted(s.ships[side], ship, true)),
  };
  const next = { ...s, mode, turn, ships, missiles, rng: volley.rng, last };
  return mode === 'ORDERS' ? withPlan(c, next) : next;
}

const freshShip = (c: Config, side: Side): ShipState => {
  const L = loadoutOf(c, side);
  const hp = pct(L.hull, c.subHpPct);
  return {
    hull: L.hull,
    sys: [hp, hp, hp, L.drive === 1 ? hp : 0],
    ammo: L.ammo,
    cooldown: 0,
    spool: 0,
    shieldEn: 0,
    disarmed: 0,
  };
};

function stepEncounter(c: Config, s: State, input: Orders | null): State {
  if (s.mode !== 'ORDERS') return s;
  const step = s.step + 1;
  if (input !== null) return resolveTurn(c, { ...s, step }, input);
  return step >= c.ceilingSteps ? { ...s, step, mode: 'ABANDONED' } : { ...s, step };
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'ORDERS', to: 'ORDERS', on: 'turn resolved or time passed' },
  { from: 'ORDERS', to: 'VICTORY', on: 'enemy destroyed or struck' },
  { from: 'ORDERS', to: 'POINTS_WIN', on: 'turn limit, more hull' },
  { from: 'ORDERS', to: 'DESTROYED', on: 'player destroyed' },
  { from: 'ORDERS', to: 'STRUCK', on: 'player disarmed' },
  { from: 'ORDERS', to: 'ESCAPED', on: 'jump drive fired' },
  { from: 'ORDERS', to: 'POINTS_LOSS', on: 'turn limit, less hull' },
  { from: 'ORDERS', to: 'ABANDONED', on: 'walk-away limit' },
];

const ALLOC_MAX = 1330;
const inRange = (n: number, max: number): boolean => n >= 0 && n <= max;

function decodeOrders(raw: readonly number[]): Orders | null {
  if (raw.length !== 4 || !raw.every((n) => Number.isInteger(n))) return null;
  const [alloc, flags, target, repair] = raw;
  const valid =
    inRange(alloc, ALLOC_MAX) && inRange(flags, 3) && inRange(target, 4) && inRange(repair, 4);
  return valid
    ? makeOrders({
        shield: Math.floor(alloc / 121),
        beam: Math.floor(alloc / 11) % 11,
        missile: alloc % 11,
        pd: flags % 2,
        spool: Math.floor(flags / 2),
        repair,
        target,
      })
    : null;
}

/** The four integers one turn's orders are logged as. */
export const encodeOrders = (o: Orders): readonly number[] => [
  o.shield * 121 + o.beam * 11 + o.missile,
  o.pd + o.spool * 2,
  o.target,
  o.repair,
];

export const CAPITAL_ENCOUNTER_SIM: MinigameSim<Config, State, Orders> = {
  maxSteps: CAPITAL_ENCOUNTER_MAX_STEPS,
  inputBudget: { maxEvents: MAX_EVENTS, arity: 4 },
  transitions: TRANSITIONS,
  init: (c) =>
    withPlan(c, {
      mode: 'ORDERS',
      step: 0,
      turn: 0,
      ships: [freshShip(c, 0), freshShip(c, 1)],
      missiles: [],
      rng: rngSeed(c.seed),
      plan: NO_ORDERS,
      tell: TELL.NONE,
      last: {
        player: NO_ORDERS,
        enemy: NO_ORDERS,
        shotDown: [0, 0],
        hullLost: [0, 0],
        downed: [0, 0],
        restored: [0, 0],
      },
    }),
  step: stepEncounter,
  isTerminal: (s) => s.mode !== 'ORDERS',
  isWin: (s) => s.mode === 'VICTORY' || s.mode === 'POINTS_WIN',
  decodeInput: decodeOrders,
  encodeInput: encodeOrders,
};
