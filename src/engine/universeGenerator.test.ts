import { describe, expect, it } from 'vitest';
import type { RouteEdge, StarNode } from './mapTypes';
import {
  type CelestialBody,
  FULL_PERIODIC_ELEMENTS,
  generateUniverseFromSeed,
  getAdjacentNodeIds,
  getVisibleUniverseEdges,
  getVisibleUniverseNodes,
  revealAroundNode,
} from './universeGenerator';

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
    const neighbors = nextFrontier.flatMap((id) => getAdjacentNodeIds(id, edges));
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

    const directSolNeighbors = getAdjacentNodeIds('sol', frozenEdges);
    expect(directSolNeighbors.length).toBeGreaterThan(0);

    expect(frozenRevealed).toContain('sol');
    for (const neighborId of directSolNeighbors) {
      expect(frozenRevealed).toContain(neighborId);
    }

    const totalSystemsCount = Object.keys(frozenNodes).length;
    expect(frozenRevealed.length).toBeLessThan(totalSystemsCount);

    const visibleInitialNodes = getVisibleUniverseNodes(frozenNodes, frozenRevealed);
    expect(Object.keys(visibleInitialNodes).length).toBe(frozenRevealed.length);

    const visibleInitialEdges = getVisibleUniverseEdges(frozenEdges, frozenRevealed);
    const revealedSet = new Set(frozenRevealed);
    for (const edge of visibleInitialEdges) {
      expect(revealedSet.has(edge.sourceId)).toBe(true);
      expect(revealedSet.has(edge.targetId)).toBe(true);
    }

    const targetNeighbor = directSolNeighbors[0];
    const expandedRevealed = revealAroundNode(frozenRevealed, targetNeighbor, frozenEdges);
    expect(expandedRevealed).not.toBe(frozenRevealed);
    expect(expandedRevealed.length).toBeGreaterThanOrEqual(frozenRevealed.length);
    for (const n of getAdjacentNodeIds(targetNeighbor, frozenEdges)) {
      expect(expandedRevealed).toContain(n);
    }
  });
});
