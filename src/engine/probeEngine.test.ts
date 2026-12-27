/**
 * Phase 1 programmable Recon Probe engine unit & property (fast-check) tests.
 * Covers range tiers, bearing fallback + lexicographic tie-breaking, system/body
 * scans + Periodic Table cataloging (fog-safe), pre-flight hop guard + auto-removal,
 * canonical turn ordering, fault isolation, and exact TICK vs offline parity.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { CelestialBody } from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import type { ActiveProbe, LostProbe, ProbeDirection, ProbeTierId } from './probe.types';
import {
  PROBE_DIRECTIONS,
  PROBE_LOG_MAX_ENTRIES,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  advanceProbesBySeconds,
  applyProbeStep,
  buyProbe,
  clearProbeFault,
  dismissProbeNotice,
  getProbeLaunchBlocker,
  launchProbe,
  LOST_PROBE_HISTORY_MAX,
  pickNextProbeEdge,
  previewProbeBearing,
  resolveProbeBearing,
  updateProbeScript,
} from './probeEngine';
import { appendLostProbe } from './probeProgramActions';
import { resolveOfflineProgression } from './offlineProgression';
import { getKnownUniverseSubgraph } from './starMapDiscovery';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';

// ── Fixtures ─────────────────────────────────────────────────────────────────

const node = (id: string, x: number, y: number): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y,
  isDiscovered: id === 'sol',
  hasSpaceport: false,
  isFrontier: id !== 'sol',
  bodyCount: 1,
});

const edge = (a: string, b: string, distanceLY: number): RouteEdge => ({
  id: `${a}~${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates: false,
});

const body = (id: string, systemId: string, minableElements: readonly string[]): CelestialBody => ({
  id,
  systemId,
  parentBodyId: null,
  kind: 'planet',
  name: `${systemId.toUpperCase()} b`,
  minableElements,
});

/**
 *            n(0,-3)
 *              |
 *   sol(0,0) — b(4,0) — c(8,0) — d(12,0) — e(16,0)
 *                |
 *              s(4,5)
 */
const NODES = [
  node('sol', 0, 0),
  node('b', 4, 0),
  node('c', 8, 0),
  node('d', 12, 0),
  node('e', 16, 0),
  node('n', 0, -3),
  node('s', 4, 5),
];
const EDGES = [
  edge('sol', 'b', 16),
  edge('b', 'c', 16),
  edge('c', 'd', 16),
  edge('d', 'e', 25),
  edge('sol', 'n', 12),
  edge('b', 's', 20),
];
const BODIES: Readonly<Record<string, readonly CelestialBody[]>> = {
  sol: [body('sol:p0', 'sol', ['H'])],
  b: [body('b:p0', 'b', ['Fe', 'Cu']), body('b:p1', 'b', ['Au'])],
  c: [body('c:p0', 'c', ['Ag'])],
  d: [body('d:p0', 'd', ['Pt'])],
  e: [body('e:p0', 'e', ['U'])],
  n: [body('n:p0', 'n', ['He'])],
  s: [body('s:p0', 's', ['Li'])],
};

function world(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('probe-fixture-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    universeNodes: Object.fromEntries(NODES.map((n) => [n.id, n])),
    universeEdges: EDGES,
    universeBodies: BODIES,
    revealedNodeIds: ['sol'],
    scannedSystemIds: ['sol'],
    scannedBodyIds: [],
    discoveredElementIds: [],
    probeChartedEdgeIds: [],
    currentLocationId: 'sol',
    probes: { recon_mk1: 1, recon_mk2: 1, recon_mk3: 1 },
    credits: 500,
    ...overrides,
  };
}

const frozen = (overrides: Partial<GameState> = {}): GameState => deepFreeze(world(overrides));

function launched(
  tierId: ProbeTierId,
  direction: ProbeDirection,
  overrides: Partial<GameState> = {}
): GameState {
  return launchProbe(frozen(overrides), tierId, direction);
}

const probeOf = (state: GameState): ActiveProbe => {
  const [probe] = state.activeProbes;
  if (!probe) throw new Error('test setup: no active probe');
  return probe;
};

describe('previewProbeBearing', () => {
  it('says a heading with a lane in its cone flies as asked', () => {
    const east = previewProbeBearing(frozen(), 'recon_mk1', 'E');
    expect(east).toMatchObject({
      requestedBearing: 'E',
      resolvedBearing: 'E',
      fallbackTriggered: false,
    });
    expect(east?.toNodeId).toBe('b');
  });

  it('says which bearing a heading with no lane would fall back to', () => {
    const southwest = previewProbeBearing(frozen(), 'recon_mk1', 'SW');
    expect(southwest?.fallbackTriggered).toBe(true);
    expect(southwest?.requestedBearing).toBe('SW');
    expect(southwest?.resolvedBearing).not.toBe('SW');
  });

  it('gives nothing when no lane leaves the system', () => {
    const lonely = frozen({ currentLocationId: 'e', universeEdges: [] });
    expect(previewProbeBearing(lonely, 'recon_mk1', 'N')).toBeNull();
  });

  it('never changes the state it previews', () => {
    const state = frozen();
    previewProbeBearing(state, 'recon_mk1', 'N');
    expect(state.nextNpcSeqId).toBe(1);
    expect(state.activeProbes).toEqual([]);
  });
});

// ── Names, findings and the lost-probe history ───────────────────────────────

describe('probe names', () => {
  it('names each launch after the next explorer, stamped with the launch time', () => {
    const first = launched('recon_mk1', 'E', {
      probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
      elapsedSeconds: 90,
    });
    expect(probeOf(first)).toMatchObject({ name: 'Aldrin-1', launchedAtSeconds: 90 });
    const second = launchProbe(deepFreeze(first), 'recon_mk1', 'N');
    expect(second.activeProbes.map((p) => p.name)).toEqual(['Aldrin-1', 'Amundsen-1']);
  });

  it('keeps the sequence going from the probe counter, so a saved game continues it', () => {
    const next = launched('recon_mk1', 'E', { nextNpcSeqId: 101 });
    expect(probeOf(next).name).toBe('Aldrin-2');
  });
});

describe('probe findings and lost-probe history', () => {
  it('records the bodies and elements a probe was first to find', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('recon_mk1', 'E')), 320);
    expect(probeOf(next).findings).toEqual({ bodyIds: ['b:p0', 'b:p1'], elementIds: [26, 29, 79] });
  });

  it('does not credit a probe with what another probe already scanned', () => {
    const base = launched('recon_mk1', 'E', {
      scannedBodyIds: ['b:p0'],
      discoveredElementIds: [26],
    });
    const next = advanceProbesBySeconds(deepFreeze(base), 320);
    expect(probeOf(next).findings).toEqual({ bodyIds: ['b:p1'], elementIds: [29, 79] });
  });

  it('leaves findings absent on a probe launched before they were recorded', () => {
    const base = launched('recon_mk1', 'E');
    const [flying] = base.activeProbes;
    if (!flying) throw new Error('test setup: no active probe');
    const { findings, ...legacyProbe } = flying;
    expect(findings).toBeDefined();
    const next = advanceProbesBySeconds(deepFreeze({ ...base, activeProbes: [legacyProbe] }), 320);
    expect(probeOf(next).findings).toBeUndefined();
  });

  it('keeps a probe that lost contact, with its route, findings and a closing log line', () => {
    const next = advanceProbesBySeconds(
      deepFreeze(launched('recon_mk1', 'E', { elapsedSeconds: 10 })),
      100_000
    );
    expect(next.activeProbes).toEqual([]);
    const [lost] = next.lostProbes ?? [];
    expect(lost).toMatchObject({
      name: 'Aldrin-1',
      tierId: 'recon_mk1',
      direction: 'E',
      reason: 'out_of_range',
      originNodeId: 'sol',
      lastSystemId: 'c',
      visitedNodeIds: ['sol', 'b', 'c'],
      discoveredCount: 2,
      launchedAtSeconds: 10,
      findings: { bodyIds: ['b:p0', 'b:p1', 'c:p0'], elementIds: [26, 29, 79, 47] },
    });
    expect(lost?.lostAtSeconds).toBeGreaterThan(10);
    expect(lost?.logs.at(-1)).toMatchObject({
      level: 'warn',
      message: 'Lost contact at C: out of range.',
    });
    expect(next.latestRetiredProbeNotice).toMatchObject({ name: 'Aldrin-1' });
  });

  it('records a dead end as a different reason', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('recon_mk3', 'E')), 100_000);
    expect(next.lostProbes?.[0]).toMatchObject({ reason: 'dead_end', lastSystemId: 'e' });
    expect(next.lostProbes?.[0]?.logs.at(-1)?.message).toBe(
      'Lost contact at E: no lane left to fly.'
    );
  });

  it('appends to a save that has no history yet', () => {
    const base = launched('recon_mk1', 'E');
    const { lostProbes, ...legacy } = base;
    expect(lostProbes).toEqual([]);
    const next = advanceProbesBySeconds(deepFreeze(legacy as GameState), 100_000);
    expect(next.lostProbes).toHaveLength(1);
  });

  it('drops the oldest record once the history is full', () => {
    const record = (n: number): LostProbe => ({
      id: `lost-${String(n)}`,
      seqId: n,
      tierId: 'recon_mk1',
      direction: 'N',
      resolvedDirection: 'N',
      reason: 'dead_end',
      originNodeId: 'sol',
      lastSystemId: 'sol',
      visitedNodeIds: ['sol'],
      discoveredCount: 0,
      bodiesScannedCount: 0,
      elementsCatalogedCount: 0,
      maxRangeLY: 40,
      remainingRangeLY: 40,
      lostAtSeconds: n,
      logs: [],
    });
    const full = Array.from({ length: LOST_PROBE_HISTORY_MAX }, (_, i) => record(i + 1));
    const next = appendLostProbe(full, record(LOST_PROBE_HISTORY_MAX + 1));
    expect(next).toHaveLength(LOST_PROBE_HISTORY_MAX);
    expect(next[0]?.id).toBe('lost-2');
    expect(next.at(-1)?.id).toBe(`lost-${String(LOST_PROBE_HISTORY_MAX + 1)}`);
  });
});

// ── Specs ────────────────────────────────────────────────────────────────────

describe('PROBE_SPECS', () => {
  it('defines the 3 Phase 1 range-tiered Recon Probes with full scanning and cataloging', () => {
    expect(PROBE_TIER_IDS).toEqual(['recon_mk1', 'recon_mk2', 'recon_mk3']);
    expect(PROBE_SPECS.recon_mk1).toMatchObject({
      name: 'Recon Probe Mk I',
      costCredits: 45,
      maxRangeLY: 40,
      secondsPerLY: 20,
      scansSystems: true,
      scansBodies: true,
      catalogsElements: true,
    });
    expect(PROBE_SPECS.recon_mk2).toMatchObject({
      name: 'Recon Probe Mk II',
      costCredits: 110,
      maxRangeLY: 65,
      secondsPerLY: 20,
      scansSystems: true,
      scansBodies: true,
      catalogsElements: true,
    });
    expect(PROBE_SPECS.recon_mk3).toMatchObject({
      name: 'Recon Probe Mk III',
      costCredits: 220,
      maxRangeLY: 100,
      secondsPerLY: 20,
      scansSystems: true,
      scansBodies: true,
      catalogsElements: true,
    });
  });

  it('lists all eight compass directions', () => {
    expect([...PROBE_DIRECTIONS]).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
  });
});

// ── Purchase ─────────────────────────────────────────────────────────────────

describe('buyProbe', () => {
  it.each(['SPACEPORT_WELCOME', 'SPACEPORT_MARKET'] as const)(
    'deducts whole credits and adds one probe in %s',
    (gamePhase) => {
      const next = buyProbe(frozen({ gamePhase, credits: 100 }), 'recon_mk1');
      expect(next.credits).toBe(55);
      expect(next.probes).toEqual({ recon_mk1: 2, recon_mk2: 1, recon_mk3: 1 });
    }
  );

  it('refuses outside a Spaceport or when credits fall short', () => {
    const hub = frozen({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(buyProbe(hub, 'recon_mk1')).toBe(hub);
    const poor = frozen({ gamePhase: 'SPACEPORT_WELCOME', credits: 219 });
    expect(buyProbe(poor, 'recon_mk3')).toBe(poor);
  });

  it('can spend the last credit exactly on Mk III', () => {
    const next = buyProbe(frozen({ gamePhase: 'SPACEPORT_MARKET', credits: 220 }), 'recon_mk3');
    expect(next.credits).toBe(0);
    expect(next.probes.recon_mk3).toBe(2);
  });
});

// ── Bearing resolver & fallback tie-breaking ─────────────────────────────────

describe('resolveProbeBearing', () => {
  const resolve = (direction: ProbeDirection, from: string, visited: readonly string[]) =>
    resolveProbeBearing(world(), { direction, visitedNodeIds: visited }, from);

  it('matches unvisited lanes inside the ±22.5° compass cone without fallback', () => {
    expect(resolve('E', 'sol', ['sol'])).toMatchObject({
      requestedBearing: 'E',
      resolvedBearing: 'E',
      fallbackTriggered: false,
      toNodeId: 'b',
    });
    expect(resolve('N', 'sol', ['sol'])).toMatchObject({
      requestedBearing: 'N',
      resolvedBearing: 'N',
      fallbackTriggered: false,
      toNodeId: 'n',
    });
  });

  it('falls back to closest unvisited outgoing lane across all directions when cone is empty', () => {
    // From sol, only N(0,-3) and E(4,0) exist. Requesting SE has E closer (dot = +0.707) than N (dot = 0).
    const se = resolve('SE', 'sol', ['sol']);
    expect(se).toMatchObject({
      requestedBearing: 'SE',
      resolvedBearing: 'E',
      fallbackTriggered: true,
      toNodeId: 'b',
    });
    // From d (only edge to c due west and e due east): if e is visited, heading E falls back to W (c).
    const back = resolve('E', 'd', ['d', 'e']);
    expect(back).toMatchObject({
      requestedBearing: 'E',
      resolvedBearing: 'W',
      fallbackTriggered: true,
      toNodeId: 'c',
    });
  });

  it('breaks exact angular ties lexicographically by toNodeId then edge.id', () => {
    // From b heading SE: c is due east (45° away), s is due south (45° away) -> exact dot tie!
    // Lexicographically 'c' < 's'.
    const tie1 = resolve('SE', 'b', ['sol', 'b']);
    expect(tie1).toMatchObject({
      requestedBearing: 'SE',
      resolvedBearing: 'E',
      fallbackTriggered: true,
      toNodeId: 'c',
    });
    // Independent of edge list ordering
    const reversed = { ...world(), universeEdges: [...EDGES].reverse() };
    expect(
      resolveProbeBearing(reversed, { direction: 'SE', visitedNodeIds: ['sol', 'b'] }, 'b')
    ).toEqual(tie1);
  });

  it('breaks ties with same toNodeId lexicographically by edge.id', () => {
    const multiEdgeWorld = {
      ...world(),
      universeEdges: [
        { id: 'edge-z', sourceId: 'sol', targetId: 'b', distanceLY: 10, hasPirates: false },
        { id: 'edge-a', sourceId: 'sol', targetId: 'b', distanceLY: 10, hasPirates: false },
      ],
    };
    const res = resolveProbeBearing(
      multiEdgeWorld,
      { direction: 'E', visitedNodeIds: ['sol'] },
      'sol'
    );
    expect(res?.edge.id).toBe('edge-a');
  });

  it('never picks an already-visited system and returns null only when all neighbors are visited', () => {
    expect(resolve('N', 'sol', ['sol', 'n'])).toMatchObject({
      fallbackTriggered: true,
      toNodeId: 'b',
    });
    expect(resolve('N', 'sol', ['sol', 'n', 'b'])).toBeNull();
    expect(
      pickNextProbeEdge(world(), { direction: 'E', visitedNodeIds: ['sol', 'b', 'n'] }, 'sol')
    ).toBeNull();
  });

  it('is deterministic and order-independent for any edge permutation (property)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...PROBE_DIRECTIONS), (direction) => {
        const forward = resolveProbeBearing(world(), { direction, visitedNodeIds: ['sol'] }, 'sol');
        const reversed = resolveProbeBearing(
          { ...world(), universeEdges: [...EDGES].reverse() },
          { direction, visitedNodeIds: ['sol'] },
          'sol'
        );
        expect(reversed).toEqual(forward);
      })
    );
  });
});

// ── Launch & monotonic seqId ─────────────────────────────────────────────────

describe('launchProbe', () => {
  it('assigns monotonic seqIds, decrements inventory, and starts the first leg', () => {
    const s1 = launched('recon_mk1', 'E', { probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 } });
    expect(s1.nextNpcSeqId).toBe(2);
    expect(probeOf(s1)).toMatchObject({
      seqId: 1,
      tierId: 'recon_mk1',
      direction: 'E',
      resolvedDirection: 'E',
      status: 'traveling',
      legToNodeId: 'b',
      maxRangeLY: 40,
      remainingRangeLY: 40,
    });
    const s2 = launchProbe(deepFreeze(s1), 'recon_mk1', 'N');
    expect(s2.nextNpcSeqId).toBe(3);
    expect(s2.activeProbes.map((p) => p.seqId)).toEqual([1, 2]);
  });

  it('records custom scriptName and source when provided', () => {
    const next = launchProbe(frozen(), 'recon_mk2', 'E', {
      scriptName: 'My Scout',
      source: 'def main():\n    return None\n',
    });
    expect(probeOf(next)).toMatchObject({
      scriptName: 'My Scout',
      source: 'def main():\n    return None\n',
      lastVerifiedSnapshot: 'def main():\n    return None\n',
    });
  });

  it('blocks launch without probe, mid-hop, at install gate, or when first leg exceeds range', () => {
    expect(
      getProbeLaunchBlocker(
        frozen({ probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 } }),
        'recon_mk1',
        'E'
      )
    ).toBe('no_probe');
    expect(
      getProbeLaunchBlocker(
        frozen({
          gamePhase: 'IN_TRANSIT',
          activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 5, energyCost: 4 },
        }),
        'recon_mk1',
        'E'
      )
    ).toBe('wrong_phase');
    expect(getProbeLaunchBlocker(frozen({ gamePhase: 'INSTALL_GATE' }), 'recon_mk1', 'E')).toBe(
      'wrong_phase'
    );
    const longFirst = frozen({
      universeEdges: [edge('sol', 'b', PROBE_SPECS.recon_mk1.maxRangeLY + 1)],
    });
    expect(getProbeLaunchBlocker(longFirst, 'recon_mk1', 'E')).toBe('out_of_range');
    expect(launchProbe(longFirst, 'recon_mk1', 'E')).toBe(longFirst);
  });
});

// ── System scan, body scan, Periodic Table cataloging & pre-flight guard ─────

describe('advanceProbesBySeconds: discovery, cataloging & auto-removal', () => {
  it('scans system, scans all bodies in reached system, and catalogs Periodic Table elements (fog-safe)', () => {
    // 320s = sol -> b (16 LY * 20s)
    const next = advanceProbesBySeconds(deepFreeze(launched('recon_mk1', 'E')), 320);
    // System scan reveals b + its neighbors (c, s)
    expect(next.scannedSystemIds).toEqual(['sol', 'b']);
    expect([...next.revealedNodeIds].sort()).toEqual(['b', 'c', 's', 'sol']);
    // Body scan scans ONLY b's bodies (never c, s, or unvisited systems)
    expect(next.scannedBodyIds).toEqual(['b:p0', 'b:p1']);
    // Periodic Table cataloging: Fe(26), Cu(29), Au(79) from b — NEVER Ag(47) from c or Li(3) from s!
    expect([...next.discoveredElementIds].sort((a, b) => a - b)).toEqual([26, 29, 79]);
    // Does not pop lastDiscovery modal
    expect(next.lastDiscovery).toBeNull();
    expect(probeOf(next)).toMatchObject({
      currentNodeId: 'b',
      discoveredCount: 1,
      bodiesScannedCount: 2,
      elementsCatalogedCount: 3,
      turnIndex: 1,
    });
    // Charted edge is routable
    const { knownEdges } = getKnownUniverseSubgraph(
      next.universeNodes,
      next.universeEdges,
      next.revealedNodeIds,
      next.scannedSystemIds,
      next.probeChartedEdgeIds
    );
    expect(knownEdges.map((e) => e.id)).toContain('sol~b');
  });

  it('pre-flight hop guard auto-removes probe on out_of_range while preserving all cataloged data', () => {
    // Mk I has 40 LY range: sol->b (16), b->c (16) -> 8 LY left; c->d needs 16 -> retires at c!
    const next = advanceProbesBySeconds(deepFreeze(launched('recon_mk1', 'E')), 100_000);
    expect(next.activeProbes).toEqual([]);
    // Cataloged bodies & elements from b and c are preserved, d's bodies are NOT scanned!
    expect(next.scannedBodyIds).toEqual(['b:p0', 'b:p1', 'c:p0']);
    expect([...next.discoveredElementIds].sort((a, b) => a - b)).toEqual([26, 29, 47, 79]);
    expect(next.latestRetiredProbeNotice).toMatchObject({
      tierId: 'recon_mk1',
      direction: 'E',
      reason: 'out_of_range',
      systemsRevealedCount: 2,
      bodiesScannedCount: 3,
      elementsCatalogedCount: 4,
      lastSystemId: 'c',
      lastSystemName: 'C',
    });
  });

  it('Mk III reaches further than Mk I and Mk II (range tier scaling)', () => {
    // sol->b(16)->c(16)->d(16)->e(25) = 73 LY total
    const mk1 = advanceProbesBySeconds(deepFreeze(launched('recon_mk1', 'E')), 100_000);
    const mk2 = advanceProbesBySeconds(deepFreeze(launched('recon_mk2', 'E')), 100_000);
    const mk3 = advanceProbesBySeconds(deepFreeze(launched('recon_mk3', 'E')), 100_000);
    expect(mk1.latestRetiredProbeNotice?.lastSystemId).toBe('c'); // 32 LY <= 40
    expect(mk2.latestRetiredProbeNotice?.lastSystemId).toBe('d'); // 48 LY <= 65, 48+25=73 > 65
    expect(mk3.latestRetiredProbeNotice?.lastSystemId).toBe('e'); // 73 LY <= 100, dead_end at e
    expect(mk3.latestRetiredProbeNotice?.reason).toBe('dead_end');
    expect(mk3.discoveredElementIds).toContain(92); // Uranium (U) at e
  });

  it('triggers Codex Victory when cataloging reaches 118 elements (without lastDiscovery modal)', () => {
    const almostFull = Array.from({ length: 117 }, (_, i) => i + 1).filter((n) => n !== 26);
    const base = launched('recon_mk1', 'E', {
      discoveredElementIds: [...almostFull, 118],
    });
    const next = advanceProbesBySeconds(deepFreeze(base), 320);
    expect(next.discoveredElementIds.length).toBeGreaterThanOrEqual(118);
    expect(next.gamePhase).toBe('END_GAME');
    expect(next.endGameOutcome?.outcome).toBe('CODEX_VICTORY');
    expect(next.lastDiscovery).toBeNull();
  });

  it('isolates faulted probes (skips their turn while peers continue flying)', () => {
    const s1 = launched('recon_mk1', 'E', { probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 } });
    const both = launchProbe(deepFreeze(s1), 'recon_mk1', 'N');
    const [eastProbe, northProbe] = both.activeProbes;
    const faultedState = applyProbeStep(deepFreeze(both), {
      probeId: eastProbe.id,
      memory: { step: 1 },
      rng: { words: [], index: 0 },
      fault: { kind: 'ValueError', message: 'boom', line: 2, col: 1, stack: [], memoryKeys: [] },
    });
    expect(faultedState.activeProbes[0].status).toBe('faulted');

    // Advance 1000s: northProbe finishes & retires at n; eastProbe stays faulted untouched!
    const after = advanceProbesBySeconds(deepFreeze(faultedState), 1000);
    expect(after.activeProbes).toHaveLength(1);
    expect(after.activeProbes[0].id).toBe(eastProbe.id);
    expect(after.activeProbes[0].status).toBe('faulted');
    expect(after.activeProbes[0].legRemainingSeconds).toBe(eastProbe.legRemainingSeconds);
    expect(after.latestRetiredProbeNotice?.lastSystemId).toBe('n');
    expect(northProbe.id).not.toBe(eastProbe.id);

    // Clearing fault lets eastProbe resume and arrive at b
    const repaired = clearProbeFault(deepFreeze(after), eastProbe.id);
    expect(repaired.activeProbes[0].status).toBe('traveling');
    const resumed = advanceProbesBySeconds(deepFreeze(repaired), 320);
    expect(resumed.scannedSystemIds).toContain('b');
  });

  it('caps probe logs at PROBE_LOG_MAX_ENTRIES (100)', () => {
    const start = launched('recon_mk1', 'E');
    const id = probeOf(start).id;
    const bigLogs = Array.from({ length: 120 }, (_, i) => ({
      atSeconds: i,
      level: 'info' as const,
      message: `line ${i}`,
    }));
    const updated = applyProbeStep(deepFreeze(start), {
      probeId: id,
      memory: {},
      rng: { words: [], index: 0 },
      fault: null,
      logs: bigLogs,
    });
    expect(probeOf(updated).logs).toHaveLength(PROBE_LOG_MAX_ENTRIES);
    expect(probeOf(updated).logs.at(-1)?.message).toBe('line 119');
  });
});

// ── Exact TICK vs deterministic offline parity ───────────────────────────────

describe('TICK vs resolveOfflineProgression exact parity', () => {
  it('matches bit-for-bit between 1 offline jump and N 1-second TICK steps (multi-probe)', () => {
    const s1 = launched('recon_mk1', 'N', {
      probes: { recon_mk1: 1, recon_mk2: 1, recon_mk3: 0 },
    });
    const start = deepFreeze(launchProbe(deepFreeze(s1), 'recon_mk2', 'E'));

    const totalSeconds = 1200;
    const offline = resolveOfflineProgression(
      start,
      1_000_000 + totalSeconds * 1000,
      1_000_000
    ).state;

    const live = Array.from({ length: totalSeconds }).reduce<GameState>(
      (acc) =>
        gameReducer(acc, {
          type: 'TICK',
          payload: { deltaMs: 1000, deltaSeconds: 1 },
        }),
      start
    );

    expect(offline.activeProbes).toEqual(live.activeProbes);
    expect(offline.revealedNodeIds).toEqual(live.revealedNodeIds);
    expect(offline.scannedSystemIds).toEqual(live.scannedSystemIds);
    expect(offline.scannedBodyIds).toEqual(live.scannedBodyIds);
    expect(offline.discoveredElementIds).toEqual(live.discoveredElementIds);
    expect(offline.latestRetiredProbeNotice).toEqual(live.latestRetiredProbeNotice);
    expect(offline.lostProbes).toEqual(live.lostProbes);
    expect(live.lostProbes?.length).toBeGreaterThan(0);
  });

  it('is independent of activeProbes array order (canonical seqId turn order)', () => {
    const s1 = launched('recon_mk1', 'N', {
      probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
    });
    const both = launchProbe(deepFreeze(s1), 'recon_mk1', 'E');
    const reversed: GameState = { ...both, activeProbes: [...both.activeProbes].reverse() };

    const a = advanceProbesBySeconds(deepFreeze(both), 100_000);
    const b = advanceProbesBySeconds(deepFreeze(reversed), 100_000);
    expect(a.revealedNodeIds).toEqual(b.revealedNodeIds);
    expect(a.scannedBodyIds).toEqual(b.scannedBodyIds);
    expect(a.discoveredElementIds).toEqual(b.discoveredElementIds);
    expect(a.latestRetiredProbeNotice).toEqual(b.latestRetiredProbeNotice);
  });
});

// ── Reducer actions ──────────────────────────────────────────────────────────

describe('reducer integration (probe actions)', () => {
  it('handles UPDATE_PROBE_SCRIPT, PROBE_STEP, PROBE_CLEAR_FAULT, and DISMISS_PROBE_NOTICE', () => {
    const sent = gameReducer(frozen(), {
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk1', direction: 'E', scriptName: 'Initial', source: 'x = 1' },
    });
    const probeId = probeOf(sent).id;

    const updated = gameReducer(deepFreeze(sent), {
      type: 'UPDATE_PROBE_SCRIPT',
      payload: {
        probeId,
        scriptName: 'Patched',
        source: 'def main():\n    return None\n',
        lastVerifiedSnapshot: 'def main():\n    return None\n',
      },
    });
    expect(probeOf(updated).scriptName).toBe('Patched');
    expect(probeOf(updated).lastVerifiedSnapshot).toBe('def main():\n    return None\n');

    const stepped = gameReducer(deepFreeze(updated), {
      type: 'PROBE_STEP',
      payload: {
        probeId,
        memory: { count: 2 },
        rng: { words: [], index: 0 },
        fault: { kind: 'NameError', message: 'oops', line: 1, col: 1, stack: [], memoryKeys: [] },
      },
    });
    expect(probeOf(stepped).status).toBe('faulted');
    expect(probeOf(stepped).memory).toEqual({ count: 2 });

    const cleared = gameReducer(deepFreeze(stepped), {
      type: 'PROBE_CLEAR_FAULT',
      payload: { probeId },
    });
    expect(probeOf(cleared).status).toBe('traveling');
    expect(probeOf(cleared).fault).toBeNull();

    // Helper direct call also works cleanly
    const viaHelper = updateProbeScript(deepFreeze(cleared), {
      probeId,
      scriptName: 'Helper',
      source: 'pass',
    });
    expect(probeOf(viaHelper).scriptName).toBe('Helper');
    const idle = frozen();
    expect(dismissProbeNotice(idle)).toBe(idle);
  });
});
