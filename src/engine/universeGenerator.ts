/**
 * Pure functional full-universe generator for the Space Exploration Idle PWA.
 *
 * Deterministically generates from `originalSeed`:
 *  1. A single connected sector graph of star systems (`universeNodes`) and
 *     hyperlane edges (`universeEdges`), anchored at `sol`.
 *  2. Planets and moons (`universeBodies`) with astronomy-style Star Codex
 *     names (`<Star> b/c/d` and `<Planet>-1/-2`), Safe/Unsafe status,
 *     minable Periodic Table elements, and matching pre-scan resource hints.
 *  3. Guaranteed coverage of all 118 Periodic Table elements (atomic numbers
 *     1..118) across Safe minable bodies.
 *  4. Initial fog-of-war visibility (`revealedNodeIds`) containing only `sol`
 *     and its immediate 1-hop neighbor systems, plus immutable expansion helpers.
 *
 * Strictly pure TypeScript: zero React, DOM, Date, or Math.random() calls,
 * and zero array mutations (`.push`, `.pop`, `.splice`, `.sort`, `.reverse`).
 */
import { GAME_CONSTANTS } from './constants';
import type { RouteEdge, StarNode } from './mapTypes';
import {
  createScopedRng,
  generateCodexMoonName,
  generateCodexPlanetName,
  generateCodexSystemName,
  pickOne,
  randomIntInclusive,
  type SeededRng,
} from './codexNaming';

// ── Types ────────────────────────────────────────────────────────────────────

export type ElementRarityTier = 'COMMON' | 'UNCOMMON' | 'RARE' | 'EXOTIC' | 'SUPERHEAVY';

export interface PeriodicElementSpec {
  readonly atomicNumber: number;
  readonly symbol: string;
  readonly rarity: ElementRarityTier;
}

export interface CelestialBody {
  readonly id: string;
  readonly systemId: string;
  readonly parentBodyId: string | null; // null for planets, planet.id for moons
  readonly kind: 'planet' | 'moon';
  readonly name: string;
  readonly safety: 'Safe' | 'Unsafe';
  readonly resourceHints: readonly string[];
  readonly minableElements: readonly string[]; // Empty [] if barren or Unsafe
}

export interface GeneratedUniverse {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
  readonly universeBodies: Readonly<Record<string, readonly CelestialBody[]>>;
  readonly revealedNodeIds: readonly string[];
}

// ── Canonical 118-Element Table (Atomic Numbers 1..118) ──────────────────────

const ALL_SYMBOLS_1_TO_118: readonly string[] = [
  'H',
  'He',
  'Li',
  'Be',
  'B',
  'C',
  'N',
  'O',
  'F',
  'Ne',
  'Na',
  'Mg',
  'Al',
  'Si',
  'P',
  'S',
  'Cl',
  'Ar',
  'K',
  'Ca',
  'Sc',
  'Ti',
  'V',
  'Cr',
  'Mn',
  'Fe',
  'Co',
  'Ni',
  'Cu',
  'Zn',
  'Ga',
  'Ge',
  'As',
  'Se',
  'Br',
  'Kr',
  'Rb',
  'Sr',
  'Y',
  'Zr',
  'Nb',
  'Mo',
  'Tc',
  'Ru',
  'Rh',
  'Pd',
  'Ag',
  'Cd',
  'In',
  'Sn',
  'Sb',
  'Te',
  'I',
  'Xe',
  'Cs',
  'Ba',
  'La',
  'Ce',
  'Pr',
  'Nd',
  'Pm',
  'Sm',
  'Eu',
  'Gd',
  'Tb',
  'Dy',
  'Ho',
  'Er',
  'Tm',
  'Yb',
  'Lu',
  'Hf',
  'Ta',
  'W',
  'Re',
  'Os',
  'Ir',
  'Pt',
  'Au',
  'Hg',
  'Tl',
  'Pb',
  'Bi',
  'Po',
  'At',
  'Rn',
  'Fr',
  'Ra',
  'Ac',
  'Th',
  'Pa',
  'U',
  'Np',
  'Pu',
  'Am',
  'Cm',
  'Bk',
  'Cf',
  'Es',
  'Fm',
  'Md',
  'No',
  'Lr',
  'Rf',
  'Db',
  'Sg',
  'Bh',
  'Hs',
  'Mt',
  'Ds',
  'Rg',
  'Cn',
  'Nh',
  'Fl',
  'Mc',
  'Lv',
  'Ts',
  'Og',
];

const COMMON_SYMBOLS = new Set([
  'H',
  'He',
  'C',
  'N',
  'O',
  'Ne',
  'Na',
  'Mg',
  'Al',
  'Si',
  'P',
  'S',
  'Cl',
  'Ar',
  'K',
  'Ca',
  'Ti',
  'Cr',
  'Mn',
  'Fe',
  'Co',
  'Ni',
  'Cu',
  'Zn',
]);

const UNCOMMON_SYMBOLS = new Set([
  'Li',
  'Be',
  'B',
  'F',
  'Sc',
  'V',
  'Ga',
  'Ge',
  'As',
  'Se',
  'Br',
  'Kr',
  'Rb',
  'Sr',
  'Y',
  'Zr',
  'Nb',
  'Mo',
  'Ru',
  'Rh',
  'Pd',
  'Ag',
  'Cd',
  'In',
  'Sn',
  'Sb',
  'Te',
  'I',
  'Xe',
  'Ba',
]);

const RARE_SYMBOLS = new Set([
  'Cs',
  'La',
  'Ce',
  'Pr',
  'Nd',
  'Sm',
  'Eu',
  'Gd',
  'Tb',
  'Dy',
  'Ho',
  'Er',
  'Tm',
  'Yb',
  'Lu',
  'Hf',
  'Ta',
  'W',
  'Re',
  'Os',
  'Ir',
  'Pt',
  'Au',
  'Hg',
  'Tl',
  'Pb',
  'Bi',
  'Th',
  'U',
  'Pu',
]);

const EXOTIC_SYMBOLS = new Set([
  'Tc',
  'Pm',
  'Po',
  'At',
  'Rn',
  'Fr',
  'Ra',
  'Ac',
  'Pa',
  'Np',
  'Am',
  'Cm',
  'Bk',
  'Cf',
  'Es',
  'Fm',
  'Md',
  'No',
  'Lr',
  'Rf',
]);

function classifyRarity(atomicNumber: number, symbol: string): ElementRarityTier {
  if (COMMON_SYMBOLS.has(symbol)) return 'COMMON';
  if (UNCOMMON_SYMBOLS.has(symbol)) return 'UNCOMMON';
  if (RARE_SYMBOLS.has(symbol)) return 'RARE';
  if (EXOTIC_SYMBOLS.has(symbol) || atomicNumber <= 104) return 'EXOTIC';
  return 'SUPERHEAVY';
}

export const FULL_PERIODIC_ELEMENTS: readonly PeriodicElementSpec[] = ALL_SYMBOLS_1_TO_118.map(
  (symbol, idx) => {
    const atomicNumber = idx + 1;
    return { atomicNumber, symbol, rarity: classifyRarity(atomicNumber, symbol) };
  }
);

const ELEMENTS_BY_TIER: Readonly<Record<ElementRarityTier, readonly PeriodicElementSpec[]>> = {
  COMMON: FULL_PERIODIC_ELEMENTS.filter((e) => e.rarity === 'COMMON'),
  UNCOMMON: FULL_PERIODIC_ELEMENTS.filter((e) => e.rarity === 'UNCOMMON'),
  RARE: FULL_PERIODIC_ELEMENTS.filter((e) => e.rarity === 'RARE'),
  EXOTIC: FULL_PERIODIC_ELEMENTS.filter((e) => e.rarity === 'EXOTIC'),
  SUPERHEAVY: FULL_PERIODIC_ELEMENTS.filter((e) => e.rarity === 'SUPERHEAVY'),
};

// ── Pure Functional Helpers ──────────────────────────────────────────────────

interface Coord {
  readonly x: number;
  readonly y: number;
}

interface RawNodeDraft extends Coord {
  readonly id: string;
  readonly radialRing: number; // 0 = Sol, 1 = inner, 2 = mid, 3 = deep sector
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function distanceBetweenCoords(a: Coord, b: Coord): number {
  return roundOneDecimal(Math.hypot(a.x - b.x, a.y - b.y));
}

function dedupeStrings(items: readonly string[]): readonly string[] {
  return Array.from(new Set(items));
}

function isFarEnough(candidate: Coord, placed: readonly Coord[], minSpacing: number): boolean {
  return placed.every(
    (node) => Math.hypot(candidate.x - node.x, candidate.y - node.y) >= minSpacing
  );
}

function resolveValidCoord(
  baseRadius: number,
  baseAngle: number,
  existing: readonly RawNodeDraft[],
  minSpacing: number,
  attempt = 0
): Coord {
  const radius = baseRadius + attempt * 0.85;
  const angle = baseAngle + attempt * 0.37;
  const candidate = {
    x: roundOneDecimal(radius * Math.cos(angle)),
    y: roundOneDecimal(radius * Math.sin(angle)),
  };
  const valid = isFarEnough(candidate, existing, minSpacing) || attempt >= 32;
  return valid
    ? candidate
    : resolveValidCoord(baseRadius, baseAngle, existing, minSpacing, attempt + 1);
}

function radialRingForIndex(index: number, totalSystems: number): number {
  const progress = index / Math.max(1, totalSystems - 1);
  return progress < 0.25 ? 1 : progress < 0.65 ? 2 : 3;
}

function baseRadiusForRing(radialRing: number, rng: SeededRng): number {
  if (radialRing === 1) return 3.2 + rng() * 3.8;
  if (radialRing === 2) return 7.2 + rng() * 6.5;
  return 14.0 + rng() * 9.0;
}

function placeNode(
  index: number,
  existing: readonly RawNodeDraft[],
  totalSystems: number,
  minSpacing: number,
  rng: SeededRng
): RawNodeDraft {
  if (index === 0) return { id: 'sol', x: 0, y: 0, radialRing: 0 };
  const radialRing = radialRingForIndex(index, totalSystems);
  const baseRadius = baseRadiusForRing(radialRing, rng);
  // Golden-angle spiral keeps successive systems spread around the sector.
  const baseAngle = (index * 2.399963229728653 + rng() * 0.45) % (Math.PI * 2);
  const coord = resolveValidCoord(baseRadius, baseAngle, existing, minSpacing);
  return {
    id: `sys-${String(index).padStart(3, '0')}`,
    x: coord.x,
    y: coord.y,
    radialRing,
  };
}

/**
 * Generates deterministic, non-overlapping star system coordinates outward from Sol (0, 0).
 */
export function generateNodeCoordinates(
  originalSeed: string,
  totalSystems: number
): readonly RawNodeDraft[] {
  const rng = createScopedRng(`${originalSeed}::sector-layout`);
  const minSpacing = Math.max(GAME_CONSTANTS.MIN_NODE_SPACING_LY * 1.6, 2.4);
  return Array.from({ length: totalSystems }).reduce<readonly RawNodeDraft[]>(
    (acc, _, idx) => [...acc, placeNode(idx, acc, totalSystems, minSpacing, rng)],
    []
  );
}

// ── Connected Hyperlane Graph ────────────────────────────────────────────────

interface NodePair {
  readonly from: RawNodeDraft;
  readonly to: RawNodeDraft;
  readonly dist: number;
}

function hasEdgeBetween(edgeList: readonly RouteEdge[], aId: string, bId: string): boolean {
  return edgeList.some(
    (e) => (e.sourceId === aId && e.targetId === bId) || (e.sourceId === bId && e.targetId === aId)
  );
}

function degreeOf(edgeList: readonly RouteEdge[], nodeId: string): number {
  return edgeList.filter((e) => e.sourceId === nodeId || e.targetId === nodeId).length;
}

function nearestPairFor(
  candidate: RawNodeDraft,
  connected: readonly RawNodeDraft[]
): NodePair | null {
  return connected.reduce<NodePair | null>((innerBest, anchor) => {
    const dist = distanceBetweenCoords(anchor, candidate);
    return innerBest === null || dist < innerBest.dist
      ? { from: anchor, to: candidate, dist }
      : innerBest;
  }, null);
}

function findNearestPair(
  connected: readonly RawNodeDraft[],
  unconnected: readonly RawNodeDraft[]
): NodePair | null {
  return unconnected.reduce<NodePair | null>((best, candidate) => {
    const nearest = nearestPairFor(candidate, connected);
    if (nearest === null) return best;
    return best === null || nearest.dist < best.dist ? nearest : best;
  }, null);
}

interface MstAcc {
  readonly connectedIds: ReadonlySet<string>;
  readonly edges: readonly RouteEdge[];
}

/** Prim's Minimum Spanning Tree rooted at index 0 ('sol') — guarantees reachability. */
function buildMstEdges(drafts: readonly RawNodeDraft[]): readonly RouteEdge[] {
  const initial: MstAcc = { connectedIds: new Set([drafts[0].id]), edges: [] };
  return Array.from({ length: drafts.length - 1 }).reduce<MstAcc>((acc) => {
    const connected = drafts.filter((d) => acc.connectedIds.has(d.id));
    const unconnected = drafts.filter((d) => !acc.connectedIds.has(d.id));
    const best = findNearestPair(connected, unconnected);
    if (best === null) return acc;
    const edge: RouteEdge = {
      id: `${best.from.id}--${best.to.id}`,
      sourceId: best.from.id,
      targetId: best.to.id,
      distanceLY: Math.max(1.0, best.dist),
    };
    return {
      connectedIds: new Set([...acc.connectedIds, best.to.id]),
      edges: [...acc.edges, edge],
    };
  }, initial).edges;
}

/** Adds short secondary hyperlane loops for strategic multi-hop route choices. */
function addLoopEdges(
  drafts: readonly RawNodeDraft[],
  mstEdges: readonly RouteEdge[],
  rng: SeededRng
): readonly RouteEdge[] {
  return drafts.reduce<readonly RouteEdge[]>((accEdges, nodeA, idxA) => {
    const candidates = drafts
      .slice(idxA + 1)
      .map((nodeB) => ({ nodeB, dist: distanceBetweenCoords(nodeA, nodeB) }))
      .filter(({ dist }) => dist <= 7.5);
    return candidates.reduce<readonly RouteEdge[]>((innerEdges, { nodeB, dist }) => {
      if (hasEdgeBetween(innerEdges, nodeA.id, nodeB.id)) return innerEdges;
      if (degreeOf(innerEdges, nodeA.id) >= 4 || degreeOf(innerEdges, nodeB.id) >= 4)
        return innerEdges;
      if (rng() > 0.38) return innerEdges;
      const loopEdge: RouteEdge = {
        id: `${nodeA.id}--${nodeB.id}`,
        sourceId: nodeA.id,
        targetId: nodeB.id,
        distanceLY: Math.max(1.0, dist),
      };
      return [...innerEdges, loopEdge];
    }, accEdges);
  }, mstEdges);
}

/**
 * Builds a guaranteed-connected hyperlane graph (MST + short local loops)
 * using purely immutable operations.
 */
export function generateConnectedEdges(
  originalSeed: string,
  drafts: readonly RawNodeDraft[]
): readonly RouteEdge[] {
  const rng = createScopedRng(`${originalSeed}::sector-edges`);
  if (drafts.length <= 1) return [];
  return addLoopEdges(drafts, buildMstEdges(drafts), rng);
}

// ── Body Composition ─────────────────────────────────────────────────────────

function pickRingTier(rng: SeededRng, radialRing: number, isStarter: boolean): PeriodicElementSpec {
  const roll = rng();
  if (isStarter || radialRing <= 1) {
    return roll < 0.72
      ? pickOne(rng, ELEMENTS_BY_TIER.COMMON)
      : pickOne(rng, ELEMENTS_BY_TIER.UNCOMMON);
  }
  if (radialRing === 2) {
    if (roll < 0.35) return pickOne(rng, ELEMENTS_BY_TIER.COMMON);
    return roll < 0.72
      ? pickOne(rng, ELEMENTS_BY_TIER.UNCOMMON)
      : pickOne(rng, ELEMENTS_BY_TIER.RARE);
  }
  if (roll < 0.2) return pickOne(rng, ELEMENTS_BY_TIER.UNCOMMON);
  if (roll < 0.55) return pickOne(rng, ELEMENTS_BY_TIER.RARE);
  return roll < 0.85
    ? pickOne(rng, ELEMENTS_BY_TIER.EXOTIC)
    : pickOne(rng, ELEMENTS_BY_TIER.SUPERHEAVY);
}

/**
 * Picks initial minable elements for a Safe body based on its sector depth ring.
 */
export function rollInitialBodyElements(
  rng: SeededRng,
  radialRing: number,
  safety: 'Safe' | 'Unsafe',
  isStarterSolBody: boolean
): readonly string[] {
  if (safety === 'Unsafe') return [];
  // ~15% of non-Sol safe bodies are barren (0 minable elements).
  if (!isStarterSolBody && rng() < 0.15) return [];
  const count = isStarterSolBody ? randomIntInclusive(rng, 2, 3) : randomIntInclusive(rng, 1, 3);
  return dedupeStrings(
    Array.from({ length: count }, () => pickRingTier(rng, radialRing, isStarterSolBody).symbol)
  );
}

function resolvePlanetSafety(
  rng: SeededRng,
  isSol: boolean,
  systemSafety: 'Safe' | 'Unsafe'
): 'Safe' | 'Unsafe' {
  if (isSol) return 'Safe';
  if (systemSafety === 'Unsafe') return rng() < 0.65 ? 'Unsafe' : 'Safe';
  return rng() < 0.2 ? 'Unsafe' : 'Safe';
}

function resolveMoonSafety(rng: SeededRng, isSol: boolean): 'Safe' | 'Unsafe' {
  if (isSol) return 'Safe';
  return rng() < 0.25 ? 'Unsafe' : 'Safe';
}

interface BodyAcc {
  readonly bodies: readonly CelestialBody[];
  readonly usedNames: ReadonlySet<string>;
}

function buildMoonBody(
  acc: BodyAcc,
  planetId: string,
  planetName: string,
  moonIndex: number,
  draft: RawNodeDraft,
  isSol: boolean,
  rng: SeededRng
): BodyAcc {
  const moonNameAlloc = generateCodexMoonName(planetName, moonIndex, acc.usedNames);
  const moonSafety = resolveMoonSafety(rng, isSol);
  const moonElements = rollInitialBodyElements(rng, draft.radialRing, moonSafety, isSol);
  const moonBody: CelestialBody = {
    id: `${planetId}:m${moonIndex}`,
    systemId: draft.id,
    parentBodyId: planetId,
    kind: 'moon',
    name: moonNameAlloc.name,
    safety: moonSafety,
    resourceHints: moonElements,
    minableElements: moonElements,
  };
  return { bodies: [...acc.bodies, moonBody], usedNames: moonNameAlloc.usedNames };
}

function buildPlanetWithMoons(
  acc: BodyAcc,
  draft: RawNodeDraft,
  hostStarName: string,
  systemSafety: 'Safe' | 'Unsafe',
  isSol: boolean,
  planetIndex: number,
  rng: SeededRng
): BodyAcc {
  const planetNameAlloc = generateCodexPlanetName(hostStarName, planetIndex, acc.usedNames);
  const planetId = `${draft.id}:p${planetIndex}`;
  const planetSafety = resolvePlanetSafety(rng, isSol, systemSafety);
  const planetElements = rollInitialBodyElements(
    rng,
    draft.radialRing,
    planetSafety,
    isSol && planetIndex < 2
  );
  const planetBody: CelestialBody = {
    id: planetId,
    systemId: draft.id,
    parentBodyId: null,
    kind: 'planet',
    name: planetNameAlloc.name,
    safety: planetSafety,
    resourceHints: planetElements,
    minableElements: planetElements,
  };
  const moonCount =
    isSol && planetIndex === 0 ? 1 : rng() < 0.45 ? randomIntInclusive(rng, 1, 2) : 0;
  return Array.from({ length: moonCount }).reduce<BodyAcc>(
    (moonAcc, __, moonIndex) =>
      buildMoonBody(moonAcc, planetId, planetNameAlloc.name, moonIndex, draft, isSol, rng),
    { bodies: [...acc.bodies, planetBody], usedNames: planetNameAlloc.usedNames }
  );
}

/**
 * Generates planets and moons for a single star system with astronomy-style
 * Star Codex names (`<Star> b`, `c`, `d` and `<Planet>-1`, `-2`).
 */
export function generateSystemBodies(
  originalSeed: string,
  draft: RawNodeDraft,
  hostStarName: string,
  systemSafety: 'Safe' | 'Unsafe',
  usedNames: ReadonlySet<string>
): { readonly bodies: readonly CelestialBody[]; readonly usedNames: ReadonlySet<string> } {
  const rng = createScopedRng(`${originalSeed}::bodies::${draft.id}`);
  const isSol = draft.id === 'sol';
  const planetCount = isSol ? 3 : randomIntInclusive(rng, 1, 4);
  return Array.from({ length: planetCount }).reduce<BodyAcc>(
    (acc, _, planetIndex) =>
      buildPlanetWithMoons(acc, draft, hostStarName, systemSafety, isSol, planetIndex, rng),
    { bodies: [], usedNames }
  );
}

// ── 118-Element Coverage Pass ────────────────────────────────────────────────

function collectPresentSymbols(
  bodiesBySystem: Readonly<Record<string, readonly CelestialBody[]>>
): ReadonlySet<string> {
  return new Set(
    Object.values(bodiesBySystem).flatMap((bodies) =>
      bodies.filter((b) => b.safety === 'Safe').flatMap((b) => b.minableElements)
    )
  );
}

function assignMissingElements(
  missing: readonly PeriodicElementSpec[],
  deepSafeBodies: readonly CelestialBody[],
  allSafeBodies: readonly CelestialBody[],
  rng: SeededRng
): ReadonlyMap<string, readonly string[]> {
  const candidatePool = deepSafeBodies.length > 0 ? deepSafeBodies : allSafeBodies;
  return missing.reduce<ReadonlyMap<string, readonly string[]>>((acc, missingEl, idx) => {
    const preferDeep =
      missingEl.rarity === 'EXOTIC' ||
      missingEl.rarity === 'SUPERHEAVY' ||
      missingEl.rarity === 'RARE';
    const pool = preferDeep && deepSafeBodies.length > 0 ? deepSafeBodies : candidatePool;
    const targetBody = pool[(idx + Math.floor(rng() * pool.length)) % pool.length];
    const existing = acc.get(targetBody.id) ?? [];
    const nextMap = new Map(acc);
    nextMap.set(targetBody.id, dedupeStrings([...existing, missingEl.symbol]));
    return nextMap;
  }, new Map());
}

function applyInjectedElements(
  body: CelestialBody,
  injected: readonly string[] | undefined
): CelestialBody {
  if (!injected) return body;
  const merged = dedupeStrings([...body.minableElements, ...injected]);
  return { ...body, minableElements: merged, resourceHints: merged };
}

/**
 * Deterministic coverage pass guaranteeing that all 118 Periodic Table elements
 * (atomic numbers 1..118) appear on at least one Safe minable celestial body.
 */
export function ensureAll118ElementsCovered(
  originalSeed: string,
  drafts: readonly RawNodeDraft[],
  bodiesBySystem: Readonly<Record<string, readonly CelestialBody[]>>
): Readonly<Record<string, readonly CelestialBody[]>> {
  const presentSymbols = collectPresentSymbols(bodiesBySystem);
  const missingElements = FULL_PERIODIC_ELEMENTS.filter((el) => !presentSymbols.has(el.symbol));
  if (missingElements.length === 0) return bodiesBySystem;

  const allSafeBodies = Object.values(bodiesBySystem).flatMap((bodies) =>
    bodies.filter((b) => b.safety === 'Safe')
  );
  if (allSafeBodies.length === 0) return bodiesBySystem;

  const ringBySystem = new Map(drafts.map((d) => [d.id, d.radialRing] as const));
  const deepSafeBodies = allSafeBodies.filter(
    (b) => (ringBySystem.get(b.systemId) ?? 1) >= 2 && b.systemId !== 'sol'
  );
  const rng = createScopedRng(`${originalSeed}::coverage-118`);
  const additions = assignMissingElements(missingElements, deepSafeBodies, allSafeBodies, rng);

  return Object.fromEntries(
    Object.entries(bodiesBySystem).map(([systemId, bodies]) => [
      systemId,
      bodies.map((body) => applyInjectedElements(body, additions.get(body.id))),
    ])
  );
}

// ── Fog of War Selectors & Expansion Helpers ─────────────────────────────────

/**
 * Returns the immediate 1-hop neighbor system IDs connected to `nodeId`.
 */
export function getAdjacentNodeIds(nodeId: string, edges: readonly RouteEdge[]): readonly string[] {
  const neighbors = edges.flatMap((edge) =>
    edge.sourceId === nodeId ? [edge.targetId] : edge.targetId === nodeId ? [edge.sourceId] : []
  );
  return dedupeStrings(neighbors);
}

/**
 * Computes the updated fog-of-war `revealedNodeIds` after arriving at or charting
 * `focusNodeId`, revealing `focusNodeId` and its direct 1-hop adjacent systems
 * without mutating inputs.
 */
export function revealAroundNode(
  revealedNodeIds: readonly string[],
  focusNodeId: string,
  edges: readonly RouteEdge[]
): readonly string[] {
  return dedupeStrings([
    ...revealedNodeIds,
    focusNodeId,
    ...getAdjacentNodeIds(focusNodeId, edges),
  ]);
}

/**
 * Pure selector returning only the star systems currently revealed through fog of war.
 */
export function getVisibleUniverseNodes(
  universeNodes: Readonly<Record<string, StarNode>>,
  revealedNodeIds: readonly string[]
): Readonly<Record<string, StarNode>> {
  const revealedSet = new Set(revealedNodeIds);
  return Object.fromEntries(Object.entries(universeNodes).filter(([id]) => revealedSet.has(id)));
}

/**
 * Pure selector returning hyperlane edges visible under fog of war.
 *
 * An edge is visible only when both endpoints are revealed. Because arriving
 * at or charting a node reveals its direct 1-hop neighbors, every hyperlane
 * incident to a revealed system is charted, while edges between two
 * unrevealed systems stay hidden.
 */
export function getVisibleUniverseEdges(
  universeEdges: readonly RouteEdge[],
  revealedNodeIds: readonly string[]
): readonly RouteEdge[] {
  const revealedSet = new Set(revealedNodeIds);
  return universeEdges.filter(
    (edge) => revealedSet.has(edge.sourceId) && revealedSet.has(edge.targetId)
  );
}

// ── Main Entry Point ─────────────────────────────────────────────────────────

interface UniverseBuildAcc {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly bodies: Readonly<Record<string, readonly CelestialBody[]>>;
  readonly usedNames: ReadonlySet<string>;
}

function buildSystemEntry(
  acc: UniverseBuildAcc,
  draft: RawNodeDraft,
  originalSeed: string
): UniverseBuildAcc {
  const isSol = draft.id === 'sol';
  const systemRng = createScopedRng(`${originalSeed}::system-meta::${draft.id}`);
  const nameAlloc = isSol
    ? { name: 'Sol', usedNames: acc.usedNames }
    : generateCodexSystemName(originalSeed, draft.id, acc.usedNames);
  const safety: 'Safe' | 'Unsafe' = isSol ? 'Safe' : systemRng() < 0.32 ? 'Unsafe' : 'Safe';
  // Starter Sol always has a Spaceport; ~12% of other Safe systems have one.
  const hasSpaceport = isSol || (safety === 'Safe' && systemRng() < 0.12);
  const bodyResult = generateSystemBodies(
    originalSeed,
    draft,
    nameAlloc.name,
    safety,
    nameAlloc.usedNames
  );
  const systemHints = dedupeStrings(bodyResult.bodies.flatMap((b) => b.resourceHints));
  const starNode: StarNode = {
    id: draft.id,
    name: nameAlloc.name,
    x: draft.x,
    y: draft.y,
    isDiscovered: isSol,
    hasSpaceport,
    isFrontier: !isSol,
    safety,
    bodyCount: bodyResult.bodies.length,
    resourceHints: [...systemHints],
  };
  return {
    nodes: { ...acc.nodes, [draft.id]: starNode },
    bodies: { ...acc.bodies, [draft.id]: bodyResult.bodies },
    usedNames: bodyResult.usedNames,
  };
}

function syncSystemResourceHints(
  nodes: Readonly<Record<string, StarNode>>,
  bodiesBySystem: Readonly<Record<string, readonly CelestialBody[]>>
): Readonly<Record<string, StarNode>> {
  return Object.fromEntries(
    Object.entries(nodes).map(([systemId, node]) => [
      systemId,
      {
        ...node,
        resourceHints: [
          ...dedupeStrings((bodiesBySystem[systemId] ?? []).flatMap((b) => b.resourceHints)),
        ],
      },
    ])
  );
}

/**
 * Generates the entire procedural universe deterministically from `originalSeed`
 * at new-game start.
 */
export function generateUniverseFromSeed(
  originalSeed: string,
  systemCount = 54
): GeneratedUniverse {
  const normalizedSeed = originalSeed.trim().length > 0 ? originalSeed.trim() : 'sol-prime-001';
  const clampedSystemCount = Math.max(12, Math.floor(systemCount));

  const drafts = generateNodeCoordinates(normalizedSeed, clampedSystemCount);
  const edges = generateConnectedEdges(normalizedSeed, drafts);

  const built = drafts.reduce<UniverseBuildAcc>(
    (acc, draft) => buildSystemEntry(acc, draft, normalizedSeed),
    { nodes: {}, bodies: {}, usedNames: new Set(['Sol']) }
  );

  const bodiesWithFullCoverage = ensureAll118ElementsCovered(normalizedSeed, drafts, built.bodies);
  const syncedNodes = syncSystemResourceHints(built.nodes, bodiesWithFullCoverage);
  // Initial fog of war: reveal only 'sol' and its immediate 1-hop neighbor systems.
  const initialRevealed = revealAroundNode(['sol'], 'sol', edges);

  return {
    originalSeed: normalizedSeed,
    universeNodes: syncedNodes,
    universeEdges: edges,
    universeBodies: bodiesWithFullCoverage,
    revealedNodeIds: initialRevealed,
  };
}
