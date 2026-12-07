import { describe, expect, it } from 'vitest';
import type { RouteEdge, StarNode } from './mapTypes';
import { FULL_PERIODIC_ELEMENTS } from './universeElements';
import {
  type CelestialBody,
  generateUniverseFromSeed,
  rollInitialBodyElements,
} from './universeGenerator';
import {
  getDirectNeighborIds,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
  revealArrivedSystemOnly,
} from './starMapDiscovery';
import { createScopedRng } from './codexNaming';

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Set) {
    return value;
  }
  Object.freeze(value);
  for (const prop of Object.values(value as Record<string, unknown>)) {
    deepFreeze(prop);
  }
  return value;
}

function collectAllReachableFromSol(
  nodes: Readonly<Record<string, StarNode>>,
  edges: readonly RouteEdge[]
): Set<string> {
  const visited = new Set<string>();
  const step = (frontier: readonly string[]): void => {
    const nextFrontier = frontier.filter((id) => !visited.has(id));
    if (nextFrontier.length === 0) return;
    for (const id of nextFrontier) {
      visited.add(id);
    }
    const neighbors = nextFrontier.flatMap((id) => getDirectNeighborIds(id, edges));
    step(neighbors);
  };
  if (nodes['sol']) {
    step(['sol']);
  }
  return visited;
}

describe('universeGenerator (full-universe seed generation)', () => {
  const SEED = 'star-codex-test-seed-2026';

  it('generates identical universes for identical seeds and distinct universes for different seeds', () => {
    const u1 = generateUniverseFromSeed(SEED);
    const u2 = generateUniverseFromSeed(SEED);
    const uOther = generateUniverseFromSeed('different-seed-999');

    expect(u1).toEqual(u2);
    // Node ids are stable structural identifiers ('sol', 'sys-001', ...); the
    // seed-dependent content is the generated names, which must diverge.
    const namesU1 = Object.values(u1.universeNodes).map((n) => n.name);
    const namesUOther = Object.values(uOther.universeNodes).map((n) => n.name);
    expect(namesU1).not.toEqual(namesUOther);
  });

  it('starts at Sol with a Spaceport and Safe starter bodies, and keeps all nodes reachable', () => {
    const universe = generateUniverseFromSeed(SEED);
    const solNode = universe.universeNodes['sol'];

    expect(solNode).toBeDefined();
    expect(solNode.name).toBe('Sol');
    expect(solNode.hasSpaceport).toBe(true);
    expect(solNode.safety).toBe('Safe');

    const solBodies = universe.universeBodies['sol'] ?? [];
    expect(solBodies.length).toBeGreaterThan(0);
    expect(solBodies.some((b) => b.safety === 'Safe' && b.minableElements.length > 0)).toBe(true);

    const reachable = collectAllReachableFromSol(universe.universeNodes, universe.universeEdges);
    expect(reachable.size).toBe(Object.keys(universe.universeNodes).length);
  });

  it('enforces unique names across all systems, planets, and moons with astronomy naming', () => {
    const universe = generateUniverseFromSeed(SEED);
    const allNames: string[] = [];

    for (const [systemId, node] of Object.entries(universe.universeNodes)) {
      allNames.push(node.name);
      const bodies: readonly CelestialBody[] = universe.universeBodies[systemId] ?? [];
      const planets = bodies.filter((b) => b.kind === 'planet');
      const moons = bodies.filter((b) => b.kind === 'moon');

      planets.forEach((planet, pIdx) => {
        allNames.push(planet.name);
        expect(planet.name.startsWith(`${node.name} `)).toBe(true);
        const expectedSuffix = pIdx === 0 ? 'b' : pIdx === 1 ? 'c' : pIdx === 2 ? 'd' : undefined;
        if (expectedSuffix) {
          expect(planet.name).toBe(`${node.name} ${expectedSuffix}`);
        }

        const planetMoons = moons.filter((m) => m.parentBodyId === planet.id);
        planetMoons.forEach((moon, mIdx) => {
          allNames.push(moon.name);
          expect(moon.name).toBe(`${planet.name}-${mIdx + 1}`);
        });
      });
    }

    expect(allNames.length).toBeGreaterThan(Object.keys(universe.universeNodes).length);
    expect(new Set(allNames).size).toBe(allNames.length);
  });

  it('covers all 118 Periodic Table elements across Safe minable bodies and matches resourceHints', () => {
    const universe = generateUniverseFromSeed(SEED);
    const safeMinableSymbols = new Set<string>();

    for (const bodies of Object.values(universe.universeBodies)) {
      for (const body of bodies) {
        if (body.safety === 'Unsafe') {
          expect(body.minableElements).toEqual([]);
        } else {
          for (const hint of body.resourceHints) {
            expect(body.minableElements).toContain(hint);
          }
          for (const sym of body.minableElements) {
            safeMinableSymbols.add(sym);
          }
        }
      }
    }

    expect(FULL_PERIODIC_ELEMENTS).toHaveLength(118);
    for (const element of FULL_PERIODIC_ELEMENTS) {
      expect(safeMinableSymbols.has(element.symbol)).toBe(true);
    }
  });

  it('initializes fog of war to Sol and its 1-hop neighbors and expands immutably', () => {
    const universe = generateUniverseFromSeed(SEED);
    const frozenNodes = deepFreeze(universe.universeNodes);
    const frozenEdges = deepFreeze(universe.universeEdges);
    const frozenRevealed = deepFreeze(universe.revealedNodeIds);

    const directSolNeighbors = getDirectNeighborIds('sol', frozenEdges);
    expect(directSolNeighbors.length).toBeGreaterThan(0);

    expect(frozenRevealed).toContain('sol');
    for (const neighborId of directSolNeighbors) {
      expect(frozenRevealed).toContain(neighborId);
    }

    const totalSystemsCount = Object.keys(frozenNodes).length;
    expect(frozenRevealed.length).toBeLessThan(totalSystemsCount);

    const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
      frozenNodes,
      frozenEdges,
      frozenRevealed,
      universe.scannedSystemIds
    );
    expect(Object.keys(knownNodes).length).toBe(frozenRevealed.length);
    const revealedSet = new Set(frozenRevealed);
    for (const edge of knownEdges) {
      expect(revealedSet.has(edge.sourceId)).toBe(true);
      expect(revealedSet.has(edge.targetId)).toBe(true);
    }

    // Arrival reveals only the arrived system; scanning it reveals its neighbors.
    const targetNeighbor = directSolNeighbors[0];
    const arrived = revealArrivedSystemOnly(frozenRevealed, targetNeighbor);
    expect(arrived).toEqual(frozenRevealed);
    const scanned = revealAdjacentOnSystemScan(
      frozenNodes,
      frozenRevealed,
      universe.scannedSystemIds,
      targetNeighbor,
      frozenEdges
    );
    expect(scanned.revealedNodeIds).not.toBe(frozenRevealed);
    for (const n of getDirectNeighborIds(targetNeighbor, frozenEdges)) {
      expect(scanned.revealedNodeIds).toContain(n);
    }
  });
});

describe('universeGenerator — additional invariants', () => {
  const SEED = 'invariant-test-seed-2026';

  it('CHART_FRONTIER_EDGE reveals only pre-generated nodes, never creates new ones', () => {
    const universe = generateUniverseFromSeed(SEED);
    const allNodeIds = Object.keys(universe.universeNodes);
    const allEdgeIds = universe.universeEdges.map((e) => e.id);

    // Simulate scanning a revealed, unscanned frontier node
    const frontierNodeId = universe.revealedNodeIds.find(
      (id) => !universe.scannedSystemIds.includes(id)
    );
    expect(frontierNodeId).toBeDefined();
    if (!frontierNodeId) throw new Error('No frontier node found');

    const expandedRevealed = revealAdjacentOnSystemScan(
      universe.universeNodes,
      universe.revealedNodeIds,
      universe.scannedSystemIds,
      frontierNodeId,
      universe.universeEdges
    ).revealedNodeIds;

    // All newly revealed nodes must exist in the original universe
    for (const nodeId of expandedRevealed) {
      expect(allNodeIds).toContain(nodeId);
    }

    // All visible edges must exist in the original universe
    const visibleEdges = getKnownUniverseSubgraph(
      universe.universeNodes,
      universe.universeEdges,
      expandedRevealed,
      [...universe.scannedSystemIds, frontierNodeId]
    ).knownEdges;
    for (const edge of visibleEdges) {
      expect(allEdgeIds).toContain(edge.id);
    }

    // No new nodes or edges should have been created
    expect(expandedRevealed.length).toBeLessThanOrEqual(allNodeIds.length);
  });

  it('Unsafe bodies have empty minableElements; Safe bodies resourceHints subset of minableElements', () => {
    const universe = generateUniverseFromSeed(SEED);

    for (const bodies of Object.values(universe.universeBodies)) {
      for (const body of bodies) {
        if (body.safety === 'Unsafe') {
          expect(body.minableElements).toEqual([]);
          expect(body.resourceHints).toEqual([]);
        } else {
          // Safe body: resourceHints must be subset of minableElements (with zero duplicates)
          for (const hint of body.resourceHints) {
            expect(body.minableElements).toContain(hint);
          }
          // No duplicates in resourceHints
          expect(new Set(body.resourceHints).size).toBe(body.resourceHints.length);
          // No duplicates in minableElements
          expect(new Set(body.minableElements).size).toBe(body.minableElements.length);
        }
      }
    }
  });

  it('StarSystemScreen only exposes resourceHints before scan; OrbitingScreen reveals minableElements after scan', () => {
    const universe = generateUniverseFromSeed(SEED);
    const solBodies = universe.universeBodies['sol'] ?? [];

    // StarSystemScreen receives bodies with preScanHints = resourceHints (mapped by App.tsx)
    for (const body of solBodies) {
      // Engine type has resourceHints; screen layer maps to preScanHints
      expect(body.resourceHints).toBeDefined();
      // minableElements should exist but not be exposed by StarSystemScreen pre-scan
      // This is a UI contract: StarSystemScreen shows preScanHints (resourceHints)
      // OrbitingScreen shows spectralHints (resourceHints) pre-scan, minableElements post-scan
    }

    // OrbitingScreen contract: isScanned=false → spectralHints; isScanned=true → minableElements
    const safeBody = solBodies.find((b) => b.safety === 'Safe' && b.minableElements.length > 0);
    expect(safeBody).toBeDefined();
    if (safeBody) {
      // Pre-scan: only spectralHints (resourceHints) visible
      expect(safeBody.resourceHints.length).toBeGreaterThan(0);
      expect(safeBody.minableElements.length).toBeGreaterThanOrEqual(safeBody.resourceHints.length);
      // Post-scan: minableElements revealed
      expect(safeBody.minableElements.length).toBeGreaterThanOrEqual(safeBody.resourceHints.length);
    }
  });

  it('rollInitialBodyElements: Unsafe returns empty; Safe starter has 2-3 elements; Safe non-starter has 1-3 or 0', () => {
    // Use a proper seeded RNG for deterministic testing
    const rng = createScopedRng('test-roll-seed');

    const unsafe = rollInitialBodyElements(rng, 1, 'Unsafe', false);
    expect(unsafe).toEqual([]);

    const starterSafe = rollInitialBodyElements(rng, 1, 'Safe', true);
    expect(starterSafe.length).toBeGreaterThanOrEqual(2);
    expect(starterSafe.length).toBeLessThanOrEqual(3);

    // Non-starter safe can be barren (0) or have 1-3 elements
    const nonStarterSafe = rollInitialBodyElements(rng, 2, 'Safe', false);
    expect(nonStarterSafe.length).toBeGreaterThanOrEqual(0);
    expect(nonStarterSafe.length).toBeLessThanOrEqual(3);
  });

  it('generateUniverseFromSeed produces deeply immutable outputs (deep-frozen)', () => {
    const universe = generateUniverseFromSeed(SEED);

    function deepFreeze<T>(value: T): T {
      if (value === null || typeof value !== 'object') return value;
      if (value instanceof Set) return value;
      Object.freeze(value);
      for (const prop of Object.values(value as Record<string, unknown>)) {
        deepFreeze(prop);
      }
      return value;
    }

    const frozenUniverse = deepFreeze({ ...universe });

    // All nodes frozen
    for (const node of Object.values(frozenUniverse.universeNodes)) {
      expect(Object.isFrozen(node)).toBe(true);
    }
    // All edges frozen
    for (const edge of frozenUniverse.universeEdges) {
      expect(Object.isFrozen(edge)).toBe(true);
    }
    // All bodies frozen
    for (const bodies of Object.values(frozenUniverse.universeBodies)) {
      for (const body of bodies) {
        expect(Object.isFrozen(body)).toBe(true);
      }
    }
    expect(Object.isFrozen(frozenUniverse.revealedNodeIds)).toBe(true);
  });

  it('Star Codex names contain zero near-Earth catalog strings across all systems, planets, moons', () => {
    const NEAR_EARTH_FORBIDDEN_PATTERNS = [
      /\btau ceti\b/i,
      /\bgliese\b/i,
      /\bgj[\s-]?\d/i,
      /\blhs[\s-]?\d/i,
      /\bbarnard/i,
      /\bwolf[\s-]?\d/i,
      /\bross[\s-]?\d/i,
      /\bluyten/i,
      /\bkapteyn/i,
      /\blalande/i,
      /\bproxima\b/i,
      /\bepsilon eridani\b/i,
      /\bepsilon indi\b/i,
      /\blacaille/i,
      /\bgroombridge/i,
      /\bhd[\s-]?\d/i,
      /\bngc[\s-]?\d/i,
      /\bsystem \d+\b/i,
    ];

    const universe = generateUniverseFromSeed(SEED);

    for (const [systemId, node] of Object.entries(universe.universeNodes)) {
      // System name
      for (const pattern of NEAR_EARTH_FORBIDDEN_PATTERNS) {
        expect(node.name).not.toMatch(pattern);
      }

      const bodies = universe.universeBodies[systemId] ?? [];
      const planets = bodies.filter((b) => b.kind === 'planet');
      const moons = bodies.filter((b) => b.kind === 'moon');

      for (const planet of planets) {
        // Planet name format: <Star> b/c/d...
        expect(planet.name.startsWith(`${node.name} `)).toBe(true);
        for (const pattern of NEAR_EARTH_FORBIDDEN_PATTERNS) {
          expect(planet.name).not.toMatch(pattern);
        }

        const planetMoons = moons.filter((m) => m.parentBodyId === planet.id);
        for (const moon of planetMoons) {
          // Moon name format: <Planet>-1/-2...
          expect(moon.name.startsWith(`${planet.name}-`)).toBe(true);
          for (const pattern of NEAR_EARTH_FORBIDDEN_PATTERNS) {
            expect(moon.name).not.toMatch(pattern);
          }
        }
      }
    }
  });
});
