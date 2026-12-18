/**
 * Spaceport markets: which elements each Spaceport trades, and at what Credit prices.
 *
 * Pure and deterministic from `originalSeed`. Each Spaceport lists a seeded subset of
 * the 118 elements, weighted toward the rarities its sector band tends to hold and toward
 * the elements mined in its own system. Its bid and ask come from seeded local demand and
 * supply. A coverage pass then lists every element no Spaceport carries at the least
 * stocked Spaceport, so each element is tradable somewhere in the universe.
 */
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import type { StarNode } from './mapTypes';
import type { PortListings, PortMarket, PortQuote } from './portMarket.types';
import { radialRingForPosition } from './universeClusters';

export const PORT_LISTING_MIN = 16;
export const PORT_LISTING_MAX = 28;

type RarityWeights = Readonly<Record<ElementRarity, number>>;

/** Inner systems stock common elements, deep systems the rare ones. */
const INNER_WEIGHTS: RarityWeights = {
  common: 6,
  uncommon: 3,
  rare: 1,
  epic: 0.4,
  legendary: 0.15,
};
const MID_WEIGHTS: RarityWeights = { common: 3, uncommon: 3, rare: 2, epic: 1, legendary: 0.4 };
const DEEP_WEIGHTS: RarityWeights = {
  common: 1.5,
  uncommon: 2.5,
  rare: 3,
  epic: 2,
  legendary: 0.8,
};

function rarityWeightsFor(node: StarNode): RarityWeights {
  const ring = radialRingForPosition(node);
  if (ring <= 1) return INNER_WEIGHTS;
  return ring === 2 ? MID_WEIGHTS : DEEP_WEIGHTS;
}

interface WeightedDraw {
  readonly pool: readonly PeriodicElement[];
  readonly picked: readonly PeriodicElement[];
}

function indexForTarget(
  pool: readonly PeriodicElement[],
  weights: RarityWeights,
  target: number
): number {
  const walk = (index: number, running: number): number => {
    if (index >= pool.length - 1) return pool.length - 1;
    const nextRunning = running + weights[pool[index].rarity];
    return target < nextRunning ? index : walk(index + 1, nextRunning);
  };
  return walk(0, 0);
}

function drawOne(rng: SeededRng, weights: RarityWeights, draw: WeightedDraw): WeightedDraw {
  const total = draw.pool.reduce((sum, element) => sum + weights[element.rarity], 0);
  const index = indexForTarget(draw.pool, weights, rng() * total);
  return {
    pool: draw.pool.filter((_, poolIndex) => poolIndex !== index),
    picked: [...draw.picked, draw.pool[index]],
  };
}

/** Weighted sample of `count` distinct elements, drawn without replacement. */
function drawListedElements(
  rng: SeededRng,
  weights: RarityWeights,
  count: number
): readonly PeriodicElement[] {
  return Array.from({ length: count }).reduce<WeightedDraw>((draw) => drawOne(rng, weights, draw), {
    pool: ELEMENTS,
    picked: [],
  }).picked;
}

/** Local demand sets the bid; local supply sets the ask. Elements mined here are cheaper to buy. */
function quoteFor(seed: string, node: StarNode, element: PeriodicElement): PortQuote {
  const rng = createScopedRng(`${seed}::market-price::${node.id}::${element.symbol}`);
  const demand = rng();
  const rawSupply = rng();
  const supply = node.resourceHints.includes(element.symbol) ? (1 + rawSupply) / 2 : rawSupply;
  const bid = Math.floor(element.baselineValue * (0.7 + 0.7 * demand));
  const ask = Math.max(Math.floor(element.baselineValue * (1.1 + 0.7 * (1 - supply))), bid + 1);
  return { bid, ask };
}

type PortBook = Readonly<Record<string, PortQuote>>;

interface PortSite {
  readonly node: StarNode;
  readonly book: PortBook;
}

function initialBook(seed: string, node: StarNode): PortBook {
  const rng = createScopedRng(`${seed}::market-listing::${node.id}`);
  const count = randomIntInclusive(rng, PORT_LISTING_MIN, PORT_LISTING_MAX);
  const chosen = drawListedElements(rng, rarityWeightsFor(node), count);
  return Object.fromEntries(
    chosen.map((element) => [element.symbol, quoteFor(seed, node, element)])
  );
}

function leastStockedIndex(sites: readonly PortSite[]): number {
  return sites.reduce(
    (best, site, index) =>
      Object.keys(site.book).length < Object.keys(sites[best].book).length ? index : best,
    0
  );
}

/** Lists each element nobody carries at the least-stocked Spaceport, keeping port sizes balanced. */
function withFullCoverage(seed: string, sites: readonly PortSite[]): readonly PortSite[] {
  if (sites.length === 0) return sites;
  const listed = new Set(sites.flatMap((site) => Object.keys(site.book)));
  return ELEMENTS.filter((element) => !listed.has(element.symbol)).reduce<readonly PortSite[]>(
    (acc, element) => {
      const target = leastStockedIndex(acc);
      return acc.map((site, index) =>
        index === target
          ? {
              ...site,
              book: { ...site.book, [element.symbol]: quoteFor(seed, site.node, element) },
            }
          : site
      );
    },
    sites
  );
}

function inAtomicOrder(book: PortBook): PortBook {
  return Object.fromEntries(
    ELEMENTS.flatMap((element) => {
      const quote = lookup(book, element.symbol);
      return quote ? [[element.symbol, quote] as const] : [];
    })
  );
}

/** The universe fields that Spaceport markets are generated from. */
export interface MarketSource {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

/**
 * Builds every Spaceport's listings from a generated universe. Systems without a
 * Spaceport get no entry. Sol always has one, so the coverage pass always has a port.
 */
export function generatePortMarkets(universe: MarketSource): PortListings {
  const { originalSeed } = universe;
  const ports = Object.values(universe.universeNodes).filter((node) => node.hasSpaceport);
  const sites = withFullCoverage(
    originalSeed,
    ports.map((node) => ({ node, book: initialBook(originalSeed, node) }))
  );
  return Object.fromEntries(
    sites.map((site): [string, PortBook] => [site.node.id, inAtomicOrder(site.book)])
  );
}

const ELEMENT_BY_SYMBOL: Readonly<Record<string, PeriodicElement>> = Object.fromEntries(
  ELEMENTS.map((element) => [element.symbol, element])
);

/**
 * The market at `systemId`, element data joined in; a system without a Spaceport lists nothing.
 * Stored listings are already in atomic-number order, so the join keeps that order.
 */
export function marketAt(listings: PortListings, systemId: string): PortMarket {
  const book = lookup(listings, systemId) ?? {};
  return {
    systemId,
    prices: Object.fromEntries(
      Object.entries(book).flatMap(([symbol, quote]) => {
        const element = lookup(ELEMENT_BY_SYMBOL, symbol);
        return element ? [[symbol, { ...element, ...quote }] as const] : [];
      })
    ),
  };
}
