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
 *  4. Initial fog-of-war visibility (`revealedNodeIds` / `scannedSystemIds`):
 *     `sol` is known and pre-scanned, revealing its 1..5 direct neighbors.
 *     Discovery rules live in `starMapDiscovery.ts`.
 *
 * Strictly pure TypeScript: zero React, DOM, Date, or Math.random() calls,
 * and zero array mutations (`.push`, `.pop`, `.splice`, `.sort`, `.reverse`).
 */
import { lookup } from '@/lib/records';
import { PIRATE_EDGE_RATE } from './pirates';
import {
  ELEMENTS_BY_TIER,
  FULL_PERIODIC_ELEMENTS,
  type PeriodicElementSpec,
} from './universeElements';
import {
  dedupeStrings,
  generateConnectedEdges,
  generateNodeCoordinates,
  type RawNodeDraft,
} from './universeLayout';
import type { RouteEdge, StarNode } from './mapTypes';
import type { CelestialBody } from './gameStateMachine.types';
import {
  createScopedRng,
  generateCodexMoonName,
  generateCodexPlanetName,
  generateCodexSystemName,
  pickOne,
  randomIntInclusive,
  type SeededRng,
} from './codexNaming';
import { createInitialDiscoveryState, syncEdgeDistancesToCoordinates } from './starMapDiscovery';
import { dockingFeeForNode } from './financials';

// ── Types ────────────────────────────────────────────────────────────────────

export type { CelestialBody } from './gameStateMachine.types';

export interface GeneratedUniverse {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
  readonly universeBodies: Readonly<Record<string, readonly CelestialBody[]>>;
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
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
    const updated = dedupeStrings([...existing, missingEl.symbol]);
    return new Map([...[...acc].filter(([k]) => k !== targetBody.id), [targetBody.id, updated]]);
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

// ── Main Entry Point ─────────────────────────────────────────────────────────

interface UniverseBuildAcc {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly bodies: Readonly<Record<string, readonly CelestialBody[]>>;
  readonly usedNames: ReadonlySet<string>;
}

function buildSystemEntry(
  acc: UniverseBuildAcc,
  draft: RawNodeDraft,
  originalSeed: string,
  forceStarterPort: boolean
): UniverseBuildAcc {
  const isSol = draft.id === 'sol';
  const systemRng = createScopedRng(`${originalSeed}::system-meta::${draft.id}`);
  const nameAlloc = isSol
    ? { name: 'Sol', usedNames: acc.usedNames }
    : generateCodexSystemName(originalSeed, draft.id, acc.usedNames);
  const safety: 'Safe' | 'Unsafe' =
    isSol || forceStarterPort ? 'Safe' : systemRng() < 0.32 ? 'Unsafe' : 'Safe';
  // Starter Sol and its nearest neighbor always have a Spaceport, so Sol's job
  // board has a reachable destination from the first scan; ~12% of other Safe
  // systems have one.
  const hasSpaceport = isSol || forceStarterPort || (safety === 'Safe' && systemRng() < 0.12);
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
    dockingFeeCredits: dockingFeeForNode(originalSeed, {
      id: draft.id,
      x: draft.x,
      y: draft.y,
      hasSpaceport,
    }),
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
 * Seeds which hyperlanes are pirated: one draw per edge (in edge order) from a
 * dedicated RNG stream, so adding this pass never perturbs other generation.
 * Sol lanes are pirate-immune; lanes touching an Unsafe system are riskier.
 */
export function assignPirateEdges(
  originalSeed: string,
  nodes: Readonly<Record<string, StarNode>>,
  edges: readonly RouteEdge[]
): readonly RouteEdge[] {
  const rng = createScopedRng(`${originalSeed}::pirate-edges`);
  return edges.map((edge) => {
    const draw = rng();
    if (edge.sourceId === 'sol' || edge.targetId === 'sol') return { ...edge, hasPirates: false };
    const unsafe =
      lookup(nodes, edge.sourceId)?.safety === 'Unsafe' ||
      lookup(nodes, edge.targetId)?.safety === 'Unsafe';
    const rate = unsafe ? PIRATE_EDGE_RATE.unsafe : PIRATE_EDGE_RATE.safe;
    return { ...edge, hasPirates: draw < rate };
  });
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
  const rawEdges = generateConnectedEdges(normalizedSeed, drafts);

  const draftById = new Map(drafts.map((d) => [d.id, d] as const));
  const starterPortNeighborId = rawEdges.reduce<string | null>((nearestId, edge) => {
    const otherId =
      edge.sourceId === 'sol' ? edge.targetId : edge.targetId === 'sol' ? edge.sourceId : null;
    if (otherId === null) return nearestId;
    const candidate = draftById.get(otherId);
    const nearest = nearestId === null ? null : draftById.get(nearestId);
    if (!candidate) return nearestId;
    if (!nearest) return otherId;
    return Math.hypot(candidate.x, candidate.y) < Math.hypot(nearest.x, nearest.y)
      ? otherId
      : nearestId;
  }, null);

  const built = drafts.reduce<UniverseBuildAcc>(
    (acc, draft) =>
      buildSystemEntry(acc, draft, normalizedSeed, draft.id === starterPortNeighborId),
    { nodes: {}, bodies: {}, usedNames: new Set(['Sol']) }
  );

  const bodiesWithFullCoverage = ensureAll118ElementsCovered(normalizedSeed, drafts, built.bodies);
  const syncedNodes = syncSystemResourceHints(built.nodes, bodiesWithFullCoverage);
  // Keep every hyperlane's distance (and thus energy/duration) equal to its drawn length.
  const edges = assignPirateEdges(
    normalizedSeed,
    syncedNodes,
    syncEdgeDistancesToCoordinates(syncedNodes, rawEdges)
  );
  // Initial fog of war: 'sol' is known and pre-scanned, revealing its 1..5 neighbors.
  const discovery = createInitialDiscoveryState(edges);

  return {
    originalSeed: normalizedSeed,
    universeNodes: syncedNodes,
    universeEdges: edges,
    universeBodies: bodiesWithFullCoverage,
    revealedNodeIds: discovery.revealedNodeIds,
    scannedSystemIds: discovery.scannedSystemIds,
  };
}
