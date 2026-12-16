/**
 * Which elements each spaceport trades. Pure and deterministic from
 * `originalSeed` + the universe's spaceports: no Date, Math.random or storage.
 *
 * Every port draws a bounded subset (MIN..MAX_PORT_ELEMENTS) weighted by rarity,
 * a per-port rarity specialty and the minerals mined in its own system. A
 * universe-wide coverage pass then lists every element at 1+ port, filling the
 * emptiest ports first so no port approaches the full table.
 */

import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import type { StarNode } from '@/engine/mapTypes';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from './elements';

export const MIN_PORT_ELEMENTS = 16;
export const MAX_PORT_ELEMENTS = 28;

const RARITY_TIERS: readonly ElementRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

const RARITY_WEIGHT: Readonly<Record<ElementRarity, number>> = {
  common: 4,
  uncommon: 3,
  rare: 2,
  epic: 1.2,
  legendary: 0.8,
};

/** Weight multiplier for the port's specialty rarity tier. */
const SPECIALTY_BOOST = 3;
/** The starter hub always stocks every common staple, so a first hold of basics always sells. */
const STARTER_PORT_ID = 'sol';

/** Weight multiplier for elements mined in the port's own system. */
const LOCAL_SUPPLY_BOOST = 4;

export interface PortElementPlan {
  /** Atomic numbers listed at the port, ascending. */
  readonly atomicNumbers: readonly number[];
  /** Symbols mined in the port's own system: cheap to buy here, weak demand. */
  readonly localSymbols: ReadonlySet<string>;
}

type PortNode = Pick<StarNode, 'id' | 'resourceHints'>;

function elementWeight(
  element: PeriodicElement,
  specialty: ElementRarity,
  local: ReadonlySet<string>
): number {
  const base = RARITY_WEIGHT[element.rarity];
  const focus = element.rarity === specialty ? SPECIALTY_BOOST : 1;
  return base * focus * (local.has(element.symbol) ? LOCAL_SUPPLY_BOOST : 1);
}

/** Weighted draw without replacement using arithmetic only, so every engine agrees. */
function drawWeighted(
  rng: SeededRng,
  weights: readonly (readonly [PeriodicElement, number])[],
  count: number
): PeriodicElement[] {
  const pool = [...weights];
  const picked: PeriodicElement[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, [, weight]) => sum + weight, 0);
    let ticket = rng() * total;
    let index = pool.findIndex(([, weight]) => (ticket -= weight) < 0);
    if (index < 0) index = pool.length - 1;
    picked.push(pool[index][0]);
    pool.splice(index, 1);
  }
  return picked;
}

function draftPortElements(originalSeed: string, port: PortNode): PeriodicElement[] {
  const rng = createScopedRng(`${originalSeed}::market-subset::${port.id}`);
  const specialty = RARITY_TIERS[Math.floor(rng() * RARITY_TIERS.length)];
  const size = randomIntInclusive(rng, MIN_PORT_ELEMENTS, MAX_PORT_ELEMENTS);
  const local = new Set(port.resourceHints);
  const staples = port.id === STARTER_PORT_ID ? starterStaples() : [];
  const weights = ELEMENTS.filter((el) => !staples.includes(el)).map(
    (el) => [el, elementWeight(el, specialty, local)] as const
  );
  return [...staples, ...drawWeighted(rng, weights, Math.max(0, size - staples.length))];
}

/** Per-port cap: the standard maximum, raised only when too few ports exist to cover 118 elements. */
function portCapacity(portCount: number): number {
  const needed = Math.ceil(ELEMENTS.length / Math.max(1, portCount));
  return needed <= MAX_PORT_ELEMENTS ? MAX_PORT_ELEMENTS : needed + 4;
}

type Listings = ReadonlyMap<string, Set<number>>;

function copiesOf(listed: Listings, atomicNumber: number): number {
  return [...listed.values()].filter((set) => set.has(atomicNumber)).length;
}

/** Elements a full port can give up without losing universe coverage (never a starter staple). */
function spareElements(listed: Listings, portId: string): number[] {
  const staples =
    portId === STARTER_PORT_ID
      ? new Set(starterStaples().map((e) => e.atomicNumber))
      : new Set<number>();
  return [...(listed.get(portId) ?? [])].filter(
    (atomicNumber) => !staples.has(atomicNumber) && copiesOf(listed, atomicNumber) > 1
  );
}

function starterStaples(): PeriodicElement[] {
  return ELEMENTS.filter((el) => el.rarity === 'common');
}

/** The port that takes the next missing element: the emptiest below the cap, else one with a spare to swap out. */
function chooseHost(listed: Listings, cap: number, rng: SeededRng): string {
  const ids = [...listed.keys()];
  const open = ids.filter((id) => (listed.get(id)?.size ?? 0) < cap);
  if (open.length > 0) {
    const least = Math.min(...open.map((id) => listed.get(id)?.size ?? 0));
    const emptiest = open.filter((id) => listed.get(id)?.size === least);
    return emptiest[Math.floor(rng() * emptiest.length)];
  }
  const swappable = ids.filter((id) => spareElements(listed, id).length > 0);
  const pool = swappable.length > 0 ? swappable : ids;
  return pool[Math.floor(rng() * pool.length)];
}

function injectMissingElements(originalSeed: string, listed: Listings): void {
  const cap = portCapacity(listed.size);
  const rng = createScopedRng(`${originalSeed}::market-coverage`);
  for (const element of ELEMENTS) {
    if (copiesOf(listed, element.atomicNumber) > 0) continue;
    const hostId = chooseHost(listed, cap, rng);
    const host = listed.get(hostId);
    if (!host) continue;
    if (host.size >= cap) {
      const spare = spareElements(listed, hostId);
      if (spare.length > 0) host.delete(spare[Math.floor(rng() * spare.length)]);
    }
    host.add(element.atomicNumber);
  }
}

/** Element plan for every spaceport; ports are processed in id order for stability. */
export function planPortElements(
  originalSeed: string,
  ports: readonly PortNode[]
): ReadonlyMap<string, PortElementPlan> {
  const ordered = [...ports].sort((a, b) => a.id.localeCompare(b.id));
  const listed = new Map(
    ordered.map(
      (port) =>
        [
          port.id,
          new Set(draftPortElements(originalSeed, port).map((el) => el.atomicNumber)),
        ] as const
    )
  );
  if (listed.size > 0) injectMissingElements(originalSeed, listed);
  return new Map(
    ordered.map((port) => [
      port.id,
      {
        atomicNumbers: [...(listed.get(port.id) ?? [])].sort((a, b) => a - b),
        localSymbols: new Set(port.resourceHints),
      },
    ])
  );
}
