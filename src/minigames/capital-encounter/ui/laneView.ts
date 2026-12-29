/** Where things sit on the combat lane, read from the sim state: pure, no React. */
import { CAPITAL_ENCOUNTER, HULL_TARGET, SYSTEM, SYSTEM_NAMES } from '../constants';
import type {
  CapitalEncounterConfig,
  CapitalEncounterSimState,
  ShipLoadout,
  ShipState,
  Side,
} from '../types';
import { systemPercent } from './encounterView';
import { distance, HULL_BOX, type MountCounts, type Slot } from './hullBlueprints';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

/** The lane's drawing box: the player's hull at the left, the enemy's at the right, facing. */
export const LANE = { width: 260, height: 92 } as const;
const EDGE = 4;
const HULL_TOP = (LANE.height - HULL_BOX.height) / 2;
const MIDLINE = LANE.height / 2;
/** Where a beam leaves a ship and a missile launches: just past the nose, on the midline. */
const MUZZLE: Slot = [HULL_BOX.width - 2, HULL_BOX.height / 2];
/** How far a missile track sits off the midline, so the two sides' tracks never overlap. */
const TRACK_OFFSET = 11;

/** A hull's corner on the lane, and whether it is drawn nose-left. */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly flipped: boolean;
}

export const placementOf = (side: Side): Placement =>
  side === 0
    ? { x: EDGE, y: HULL_TOP, flipped: false }
    : { x: LANE.width - EDGE - HULL_BOX.width, y: HULL_TOP, flipped: true };

/** A point of a hull's own box as it lands on the lane. */
export function toLane(side: Side, [x, y]: Slot): Slot {
  const at = placementOf(side);
  return [at.x + (at.flipped ? HULL_BOX.width - x : x), at.y + y];
}

/** The line of a shot from your muzzle to the middle of the part it is aimed at. */
export interface Sightline {
  readonly from: Slot;
  readonly to: Slot;
}

/** Stops the line at the edge of the ring that marks the aimed part, so the ring stays clear. */
export function sightline(aim: { readonly x: number; readonly y: number; readonly r: number }) {
  const from = toLane(0, MUZZLE);
  const [cx, cy] = toLane(1, [aim.x, aim.y]);
  const run = distance(cx, cy, from[0], from[1]);
  const keep = run === 0 ? 0 : Math.max(0, run - aim.r) / run;
  const to: Slot = [from[0] + (cx - from[0]) * keep, from[1] + (cy - from[1]) * keep];
  return { from, to } satisfies Sightline;
}

/** Missiles of one side that land on the same turn, drawn as one blip. */
export interface Blip {
  readonly owner: Side;
  /** Turns left before they land. */
  readonly eta: number;
  readonly count: number;
  readonly x: number;
  readonly y: number;
}

/** How far along its track a missile is, from just launched (near 0) to landing (near 1). */
export const flightProgress = (eta: number, flight: number): number =>
  Math.min(1, Math.max(0, (flight - eta + 1) / (flight + 1)));

/** The missiles in flight, one blip per side and arrival turn, placed along that side's track. */
export function blipsOf(state: State, config: Config): readonly Blip[] {
  const groups = new Map<string, { owner: Side; eta: number; count: number }>();
  for (const { owner, eta } of state.missiles) {
    const key = `${String(owner)}:${String(eta)}`;
    const held = groups.get(key);
    groups.set(key, { owner, eta, count: (held?.count ?? 0) + 1 });
  }
  return [...groups.values()].map((group) => {
    const [fromX] = toLane(group.owner, MUZZLE);
    const [toX] = toLane(group.owner === 0 ? 1 : 0, MUZZLE);
    const along = flightProgress(group.eta, config.flight);
    return {
      ...group,
      x: fromX + (toX - fromX) * along,
      y: MIDLINE + (group.owner === 0 ? -TRACK_OFFSET : TRACK_OFFSET),
    };
  });
}

/** The shimmer in front of a ship's bow: how many arcs, and how bright. */
export interface ShieldGlow {
  readonly arcs: number;
  /** 0 to 1: the share of the ship's shield capacity in use. */
  readonly strength: number;
}

const MAX_ARCS = 3;
const GLOW_FLOOR = 0.25;

/** An offline or absent shield shows nothing; a ready one always shows a faint arc, brighter with EN. */
export function shieldGlow(online: boolean, en: number, generators: number): ShieldGlow {
  if (!online || generators <= 0) return { arcs: 0, strength: 0 };
  const capacity = generators * CAPITAL_ENCOUNTER.EN_PER_MOUNT;
  const share = Math.min(1, Math.max(0, en / capacity));
  const arcs = Math.min(MAX_ARCS, Math.max(1, Math.ceil(en / CAPITAL_ENCOUNTER.EN_PER_MOUNT)));
  return { arcs, strength: GLOW_FLOOR + (1 - GLOW_FLOOR) * share };
}

/** A part's state, for colouring its mounts: whole, hurt below half, or knocked out. */
export type PartCondition = 'whole' | 'hurt' | 'down';

export const conditionOf = (percent: number): PartCondition =>
  percent <= 0 ? 'down' : percent <= 50 ? 'hurt' : 'whole';

/** How many of each mount a loadout fits, for placing them on a hull. */
export const mountsOf = (loadout: ShipLoadout): MountCounts => ({
  beams: loadout.beamMounts,
  launchers: loadout.launchers,
  shields: loadout.shieldGens,
});

/** Each system's condition on one ship, for colouring its mounts. */
export interface PartConditions {
  readonly shields: PartCondition;
  readonly beams: PartCondition;
  readonly launchers: PartCondition;
  readonly drive: PartCondition;
}

export function conditionsOf(
  ship: ShipState,
  loadout: ShipLoadout,
  config: Config
): PartConditions {
  const at = (system: number) => conditionOf(systemPercent(ship, system, loadout, config));
  return {
    shields: at(SYSTEM.SHIELDS),
    beams: at(SYSTEM.BEAM),
    launchers: at(SYSTEM.MISSILES),
    drive: at(SYSTEM.DRIVE),
  };
}

const turnsText = (eta: number): string => `${String(eta)} ${eta === 1 ? 'turn' : 'turns'}`;

const salvoText = (blips: readonly Blip[], owner: Side, whose: string): string => {
  const mine = blips.filter((blip) => blip.owner === owner);
  if (mine.length === 0) return '';
  const parts = mine.map(({ count, eta }) => `${String(count)} landing in ${turnsText(eta)}`);
  return `${whose} missiles: ${parts.join(', ')}.`;
};

/** What the lane shows, in words, for a screen reader. */
export function laneSummary(state: State, config: Config, aimed: number): string {
  const blips = blipsOf(state, config);
  const target = aimed === HULL_TARGET ? 'hull' : SYSTEM_NAMES[aimed].toLowerCase();
  const sides = [salvoText(blips, 0, 'Your'), salvoText(blips, 1, 'Enemy')].filter(
    (text) => text !== ''
  );
  return [`Your shot is aimed at the enemy ${target}.`, ...sides].join(' ');
}
