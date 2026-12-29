/** What the Capital Encounter screen shows, read from the sim state: pure, no React. */
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import {
  CAPITAL_ENCOUNTER,
  ENEMY_CLASSES,
  HULL_TARGET,
  SYSTEM,
  SYSTEM_BITS,
  SYSTEM_NAMES,
} from '../constants';
import { bountyOf, lossPercentOf } from '../settle';
import { legalOrders, makeOrders } from '../sim';
import type {
  CapitalEncounterConfig,
  CapitalEncounterSimState,
  Orders,
  ShipLoadout,
  ShipState,
} from '../types';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;
const { SHIELDS, BEAM, MISSILES, DRIVE } = SYSTEM;
/** Order in which a repair order picks the system to mend. */
const REPAIR_ORDER: readonly number[] = [BEAM, MISSILES, SHIELDS, DRIVE];
const TELL_CHIPS: readonly string[] = ['Quiet', 'Beam-heavy', 'Missile-heavy', 'Shield-heavy'];

/** The screen's draft orders: `repair` is 1 to mend whichever system is offline. */
export const DEFAULT_DRAFT: Orders = makeOrders({ shield: 3, beam: 4, missile: 3 });

/** What the enemy's capacitors hint, as a short chip. */
export const tellChip = (tell: number): string => TELL_CHIPS[tell] ?? TELL_CHIPS[0];

export const percentOf = (value: number, whole: number): number =>
  whole <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value * 100) / whole)));

/** A system's health as a percent of what a fresh one holds. */
export const systemPercent = (ship: ShipState, system: number, loadout: ShipLoadout, c: Config) =>
  percentOf(ship.sys[system], Math.floor((loadout.hull * c.subHpPct) / 100));

/** The first offline system a repair would mend, or -1 when none is. */
export const firstOffline = (ship: ShipState, loadout: ShipLoadout): number =>
  REPAIR_ORDER.find((sys) => ship.sys[sys] === 0 && (sys !== DRIVE || loadout.drive === 1)) ?? -1;

/** The draft as the sim would carry it out: repair names its system, and what the reactor cannot pay is dropped. */
export function ordersFor(draft: Orders, config: Config, state: State): Orders {
  const ship = state.ships[0];
  const broken = firstOffline(ship, config.player);
  const repair = draft.repair === 1 && broken >= 0 ? broken + 1 : 0;
  return legalOrders(config, ship, 0, makeOrders({ ...draft, repair }));
}

export const reactorUsed = (o: Orders, c: Config): number =>
  o.shield +
  o.beam +
  o.missile +
  o.pd * c.pdCost +
  o.spool * c.spoolCost +
  (o.repair > 0 ? c.repairCost : 0);

/** EN the toggles that are on take from the reactor, before the dials get any. */
export const togglesSpent = (orders: Orders, c: Config): number =>
  reactorUsed({ ...orders, shield: 0, beam: 0, missile: 0 }, c);

/** The reading under a toggle: its cost, or why it cannot be used right now. */
export function toggleDetail(cost: number, unavailable: string | null, fits: boolean): string {
  if (unavailable !== null) return unavailable;
  return fits ? `${String(cost)} EN` : 'no EN';
}

/** The most EN one dial can take: its mounts' share, or nothing when the system cannot act. */
export const dialCap = (mounts: number, online: boolean): number =>
  online ? mounts * CAPITAL_ENCOUNTER.EN_PER_MOUNT : 0;

/** The system the shot really goes to: an offline system is aimed at the hull. */
export const aimedAt = (orders: Orders, foe: ShipState): number =>
  orders.target < HULL_TARGET && foe.sys[orders.target] > 0 ? orders.target : HULL_TARGET;

export const inboundAt = (state: State, owner: 0 | 1): number =>
  state.missiles.filter((m) => m.owner === owner).length;

const namesIn = (mask: number): string =>
  SYSTEM_NAMES.filter((_, i) => Math.floor(mask / SYSTEM_BITS[i]) % 2 === 1)
    .join(', ')
    .toLowerCase();

/** One line on what the last turn did, short enough for the ticker under the lane. */
export function turnReport(state: State): string {
  if (state.turn === 0) return 'Split the reactor, aim, then FIRE.';
  const { hullLost, downed, restored, shotDown } = state.last;
  const stopped = shotDown[0] + shotDown[1];
  const notes = [
    downed[1] > 0 ? `Enemy ${namesIn(downed[1])} out.` : '',
    downed[0] > 0 ? `Your ${namesIn(downed[0])} out.` : '',
    restored[0] > 0 ? `Your ${namesIn(restored[0])} back.` : '',
    stopped > 0 ? `${String(stopped)} ${stopped === 1 ? 'missile' : 'missiles'} shot down.` : '',
  ].filter((note) => note !== '');
  const head = `Turn ${String(state.turn)}: dealt ${String(hullLost[1])}, took ${String(hullLost[0])}.`;
  return [head, ...notes].join(' ');
}

export const stakesLine = (config: Config): string =>
  `Win: ${String(bountyOf(config))} credits and salvage. Jump away or lose on points: half your cargo. Destroyed or disarmed: all of it.`;

export function introLines(config: Config): readonly string[] {
  const cls = ENEMY_CLASSES[config.classIndex];
  return [
    `${cls.name}, tier ${String(config.tier)}. ${cls.blurb}`,
    `Split ${String(REACTOR_EN)} EN of reactor between shields, beams and missiles, then aim at one enemy system or its hull. The enemy has chosen before you do; its capacitors hint at where. After ${String(config.turnCap)} turns the stronger hull wins.`,
  ];
}

const ENDINGS: Readonly<Record<string, string>> = {
  DESTROYED: 'Your ship was destroyed.',
  STRUCK: 'Your weapons were silenced and you struck your colours.',
  ESCAPED: 'You jumped clear.',
  POINTS_LOSS: 'The turn limit came with the weaker hull.',
  ABANDONED: 'No orders came and the enemy drove you off.',
};

function playedTurns(finalState: unknown): number | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('turn' in finalState))
    return undefined;
  return typeof finalState.turn === 'number' ? finalState.turn : undefined;
}

function winLine(result: MinigameResult, finalState: unknown, config: Config): string {
  const turns = playedTurns(finalState);
  if (result.finalMode === 'POINTS_WIN')
    return 'The turn limit came with the stronger hull: a win on points.';
  if (turns !== undefined)
    return `The ${ENEMY_CLASSES[config.classIndex].name} fell in ${String(turns)} turns.`;
  return 'The enemy broke off.';
}

/** The Results lines: how it ended, then what it paid or cost. */
export function summaryLines(
  result: MinigameResult,
  finalState: unknown,
  config: Config
): readonly string[] {
  if (result.won) {
    const reward =
      result.practice === true
        ? 'Practice run: nothing was paid.'
        : `Bounty ${String(bountyOf(config))} credits, plus salvage from the wreck.`;
    return [winLine(result, finalState, config), reward];
  }
  const cost =
    result.practice === true
      ? 'Practice run: nothing was lost.'
      : `You lost ${lossPercentOf(result.finalMode) === 100 ? 'all' : 'half'} of your cargo.`;
  return [ENDINGS[result.finalMode] ?? 'The Quark flip failed and you fled.', cost];
}
