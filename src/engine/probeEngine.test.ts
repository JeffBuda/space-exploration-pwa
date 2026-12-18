/**
 * Unmanned probe engine tests. Worlds are small hand-built maps so every
 * geometry / range / tie case is exact; inputs are deep-frozen to prove the
 * engine is copy-on-write.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import type { RouteEdge, StarNode } from './mapTypes';
import type { ActiveProbe, ProbeDirection } from './probe.types';
import {
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
  advanceProbesBySeconds,
  buyProbe,
  dismissProbeNotice,
  getProbeLaunchBlocker,
  launchProbe,
  pickNextProbeEdge,
} from './probeEngine';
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
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});

const edge = (a: string, b: string, distanceLY: number): RouteEdge => ({
  id: `${a}~${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates: false,
});

/**
 *            n(0,-3)
 *              |
 *   sol(0,0) — b(4,0) — c(8,0) — d(12,0)
 *                |
 *              s(4,5)
 */
const NODES = [
  node('sol', 0, 0),
  node('b', 4, 0),
  node('c', 8, 0),
  node('d', 12, 0),
  node('n', 0, -3),
  node('s', 4, 5),
];
const EDGES = [
  edge('sol', 'b', 16),
  edge('b', 'c', 16),
  edge('c', 'd', 16),
  edge('sol', 'n', 12),
  edge('b', 's', 20),
];

function world(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('probe-fixture-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    universeNodes: Object.fromEntries(NODES.map((n) => [n.id, n])),
    universeEdges: EDGES,
    revealedNodeIds: ['sol'],
    scannedSystemIds: ['sol'],
    probeChartedEdgeIds: [],
    currentLocationId: 'sol',
    probes: { recon: 1, survey: 1 },
    credits: 500,
    ...overrides,
  };
}

const frozen = (overrides: Partial<GameState> = {}): GameState => deepFreeze(world(overrides));

function launched(
  tierId: 'recon' | 'survey',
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

// ── Specs ────────────────────────────────────────────────────────────────────

describe('PROBE_SPECS', () => {
  it('uses whole-integer Credit prices and the specified ranges', () => {
    expect(PROBE_SPECS.recon).toMatchObject({
      costCredits: 45,
      maxRangeLY: 40,
      scansSystems: false,
    });
    expect(PROBE_SPECS.survey).toMatchObject({
      costCredits: 120,
      maxRangeLY: 60,
      scansSystems: true,
    });
    for (const tier of PROBE_TIER_IDS) {
      expect(Number.isInteger(PROBE_SPECS[tier].costCredits)).toBe(true);
      expect(PROBE_SPECS[tier].secondsPerLY).toBeGreaterThan(0);
    }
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
      const next = buyProbe(frozen({ gamePhase, credits: 100 }), 'recon');
      expect(next.credits).toBe(55);
      expect(next.probes).toEqual({ recon: 2, survey: 1 });
    }
  );

  it('refuses outside a Spaceport', () => {
    const state = frozen({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(buyProbe(state, 'recon')).toBe(state);
  });

  it('refuses when Credits fall short', () => {
    const state = frozen({ gamePhase: 'SPACEPORT_WELCOME', credits: 119 });
    expect(buyProbe(state, 'survey')).toBe(state);
  });

  it('can spend the last credit exactly', () => {
    const next = buyProbe(frozen({ gamePhase: 'SPACEPORT_MARKET', credits: 120 }), 'survey');
    expect(next.credits).toBe(0);
    expect(next.probes.survey).toBe(2);
  });
});

// ── Edge selection ───────────────────────────────────────────────────────────

describe('pickNextProbeEdge', () => {
  const pick = (direction: ProbeDirection, from: string, visited: readonly string[]) =>
    pickNextProbeEdge(world(), { id: 'p1', direction, visitedNodeIds: visited }, from);

  it('takes the lane that best matches the heading', () => {
    expect(pick('E', 'sol', ['sol'])?.toNodeId).toBe('b');
    expect(pick('N', 'sol', ['sol'])?.toNodeId).toBe('n');
  });

  it('only considers the forward hemisphere', () => {
    // d has one lane, back west (dot -1 for an eastbound probe); sol has none toward the SW.
    expect(pick('E', 'd', ['d'])).toBeNull();
    expect(pick('SW', 'sol', ['sol'])).toBeNull();
    expect(pick('W', 'd', ['d'])?.toNodeId).toBe('c');
  });

  it('includes a lane exactly perpendicular to the heading (dot = 0)', () => {
    // From b heading N: c lies due east (dot 0, kept); s lies due south (dot -1, dropped).
    expect(pick('N', 'b', ['sol', 'b'])?.toNodeId).toBe('c');
  });

  it('prefers the higher dot product among several forward lanes', () => {
    // From b: heading E → c (dot 1) beats s (dot 0); heading S → s beats c.
    expect(pick('E', 'b', ['sol', 'b'])?.toNodeId).toBe('c');
    expect(pick('S', 'b', ['sol', 'b'])?.toNodeId).toBe('s');
  });

  it('never returns an already-visited system', () => {
    expect(pick('N', 'sol', ['sol', 'n'])?.toNodeId).toBe('b');
    expect(pick('N', 'sol', ['sol', 'n', 'b'])).toBeNull();
    expect(pick('E', 'sol', ['sol', 'b', 'n'])).toBeNull();
  });

  it('breaks exact ties deterministically from the seed and probe id', () => {
    const first = pick('SE', 'b', ['sol', 'b']);
    const second = pick('SE', 'b', ['sol', 'b']);
    expect(first).not.toBeNull();
    expect(second?.toNodeId).toBe(first?.toNodeId);
    expect(['c', 's']).toContain(first?.toNodeId);
  });

  it('is independent of the order of the edge list', () => {
    const reversed = { ...world(), universeEdges: [...EDGES].reverse() };
    const probe = { id: 'p1', direction: 'SE' as const, visitedNodeIds: ['sol', 'b'] };
    expect(pickNextProbeEdge(reversed, probe, 'b')?.toNodeId).toBe(
      pickNextProbeEdge(world(), probe, 'b')?.toNodeId
    );
  });

  it('returns null for an unknown system', () => {
    expect(pick('E', 'nowhere', [])).toBeNull();
  });

  it('can pick different lanes for different probe ids on a tie', () => {
    const picks = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(
        (id) =>
          pickNextProbeEdge(world(), { id, direction: 'SE', visitedNodeIds: ['sol', 'b'] }, 'b')
            ?.toNodeId
      )
    );
    expect(picks.size).toBe(2);
  });
});

// ── Launch ───────────────────────────────────────────────────────────────────

describe('launchProbe', () => {
  it('consumes one probe and starts the first leg along the heading', () => {
    const next = launched('recon', 'E');
    const probe = probeOf(next);
    expect(next.probes).toEqual({ recon: 0, survey: 1 });
    expect(probe).toMatchObject({
      tierId: 'recon',
      direction: 'E',
      originNodeId: 'sol',
      currentNodeId: 'sol',
      legToNodeId: 'b',
      legEdgeId: 'sol~b',
      legDistanceLY: 16,
      remainingRangeLY: 40,
      visitedNodeIds: ['sol'],
      discoveredCount: 0,
    });
    expect(probe.legRemainingSeconds).toBe(16 * PROBE_SPECS.recon.secondsPerLY);
  });

  it('does not reveal anything at launch', () => {
    const next = launched('survey', 'E');
    expect(next.revealedNodeIds).toEqual(['sol']);
    expect(next.scannedSystemIds).toEqual(['sol']);
  });

  it('is blocked without a probe, mid-hop, at the install gate, or with no lane that way', () => {
    expect(getProbeLaunchBlocker(frozen({ probes: { recon: 0, survey: 0 } }), 'recon', 'E')).toBe(
      'no_probe'
    );
    expect(
      getProbeLaunchBlocker(
        frozen({
          gamePhase: 'IN_TRANSIT',
          activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 5, energyCost: 4 },
        }),
        'recon',
        'E'
      )
    ).toBe('wrong_phase');
    expect(getProbeLaunchBlocker(frozen({ gamePhase: 'INSTALL_GATE' }), 'recon', 'E')).toBe(
      'wrong_phase'
    );
    expect(getProbeLaunchBlocker(frozen(), 'recon', 'SW')).toBe('no_lane');
    expect(getProbeLaunchBlocker(frozen(), 'recon', 'E')).toBeNull();
  });

  it('refuses a first lane longer than the probe range without consuming it', () => {
    const state = frozen({
      universeEdges: [edge('sol', 'b', PROBE_SPECS.recon.maxRangeLY + 1), ...EDGES.slice(1)],
    });
    expect(getProbeLaunchBlocker(state, 'recon', 'E')).toBe('out_of_range');
    expect(launchProbe(state, 'recon', 'E')).toBe(state);
  });

  it('returns the same state when blocked (probe is never consumed for nothing)', () => {
    const state = frozen();
    expect(launchProbe(state, 'recon', 'SW')).toBe(state);
    const empty = frozen({ probes: { recon: 0, survey: 0 } });
    expect(launchProbe(empty, 'recon', 'E')).toBe(empty);
  });

  it('allows launching from a Spaceport and from mid-system phases', () => {
    for (const gamePhase of ['SPACEPORT_WELCOME', 'SPACEPORT_MARKET', 'ORBITING_BODY'] as const) {
      expect(launched('recon', 'E', { gamePhase }).activeProbes).toHaveLength(1);
    }
  });

  it('gives simultaneous probes distinct ids', () => {
    const state = launchProbe(
      launched('recon', 'E', { probes: { recon: 2, survey: 0 } }),
      'recon',
      'E'
    );
    const [first, second] = state.activeProbes;
    expect(state.activeProbes).toHaveLength(2);
    expect(first?.id).not.toBe(second?.id);
  });
});

// ── Time & discovery ─────────────────────────────────────────────────────────

describe('advanceProbesBySeconds', () => {
  it('returns the same state with no probes or a non-positive delta', () => {
    const idle = frozen();
    expect(advanceProbesBySeconds(idle, 100)).toBe(idle);
    const flying = deepFreeze(launched('recon', 'E'));
    expect(advanceProbesBySeconds(flying, 0)).toBe(flying);
    expect(advanceProbesBySeconds(flying, -5)).toBe(flying);
    expect(advanceProbesBySeconds(flying, Number.NaN)).toBe(flying);
  });

  it('counts down the leg without revealing anything mid-flight', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('recon', 'E')), 30);
    expect(probeOf(next).legRemainingSeconds).toBe(290);
    expect(next.revealedNodeIds).toEqual(['sol']);
    expect(next.latestRetiredProbeNotice).toBeNull();
  });

  it('Recon reveals only the systems and lanes it reaches', () => {
    // 320 s = leg to b (16 LY × 20 s); b's neighbors (s) must stay hidden.
    const next = advanceProbesBySeconds(deepFreeze(launched('recon', 'E')), 320);
    expect(next.revealedNodeIds).toEqual(['sol', 'b']);
    expect(next.scannedSystemIds).toEqual(['sol']);
    expect(next.probeChartedEdgeIds).toEqual(['sol~b']);
    expect(probeOf(next)).toMatchObject({
      currentNodeId: 'b',
      legToNodeId: 'c',
      remainingRangeLY: 24,
      discoveredCount: 1,
      visitedNodeIds: ['sol', 'b'],
    });
  });

  it('charts the lanes a Recon probe flew even though neither end is scanned', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('recon', 'E')), 640);
    expect(next.revealedNodeIds).toEqual(['sol', 'b', 'c']);
    const { knownEdges } = getKnownUniverseSubgraph(
      next.universeNodes,
      next.universeEdges,
      next.revealedNodeIds,
      next.scannedSystemIds,
      next.probeChartedEdgeIds
    );
    expect(knownEdges.map((e) => e.id)).toEqual(['sol~b', 'b~c']);
  });

  it('Survey also scans each reached system, revealing its neighbors', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('survey', 'E')), 480);
    // Reached b (480 s = 16 LY × 30 s): scans b → reveals sol, c, s.
    expect(next.scannedSystemIds).toEqual(['sol', 'b']);
    expect([...next.revealedNodeIds].sort()).toEqual(['b', 'c', 's', 'sol']);
    expect(next.universeNodes.b).toMatchObject({ isDiscovered: true, isFrontier: false });
  });

  it('keeps scanned ⊆ revealed ⊆ universeNodes', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('survey', 'E')), 100_000);
    for (const id of next.scannedSystemIds) expect(next.revealedNodeIds).toContain(id);
    for (const id of next.revealedNodeIds) expect(next.universeNodes[id]).toBeDefined();
    expect(new Set(next.revealedNodeIds).size).toBe(next.revealedNodeIds.length);
  });

  it('retires before an overly long lane without revealing the far system', () => {
    // Recon range 40: legs sol→b (16) and b→c (16) leave 8 LY; c→d needs 16.
    const next = advanceProbesBySeconds(deepFreeze(launched('recon', 'E')), 100_000);
    expect(next.activeProbes).toEqual([]);
    expect(next.revealedNodeIds).toEqual(['sol', 'b', 'c']);
    expect(next.revealedNodeIds).not.toContain('d');
    expect(next.latestRetiredProbeNotice).toMatchObject({
      tierId: 'recon',
      direction: 'E',
      reason: 'out_of_range',
      systemsRevealedCount: 2,
      lastSystemId: 'c',
      lastSystemName: 'C',
    });
  });

  it('retires at a dead end (no unvisited forward lane)', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('survey', 'E')), 100_000);
    // Survey range 60 covers sol→b→c→d (48 LY); d has no lane further east.
    expect(next.activeProbes).toEqual([]);
    expect(next.latestRetiredProbeNotice).toMatchObject({
      tierId: 'survey',
      reason: 'dead_end',
      systemsRevealedCount: 3,
      lastSystemId: 'd',
    });
    expect(next.revealedNodeIds).toContain('d');
  });

  it('never revisits a system', () => {
    const next = advanceProbesBySeconds(deepFreeze(launched('survey', 'E')), 100_000);
    expect(new Set(next.revealedNodeIds).size).toBe(next.revealedNodeIds.length);
    const north = advanceProbesBySeconds(deepFreeze(launched('survey', 'N')), 100_000);
    expect(north.latestRetiredProbeNotice).toMatchObject({ lastSystemId: 'n', reason: 'dead_end' });
  });

  it('resolves many legs inside one large delta exactly like many small ticks', () => {
    const start = deepFreeze(launched('survey', 'E'));
    const big = advanceProbesBySeconds(start, 5_000);
    const small = Array.from({ length: 5_000 }).reduce<GameState>(
      (state) => advanceProbesBySeconds(state, 1),
      start
    );
    expect(big).toEqual(small);
  });

  it('latestRetiredProbeNotice is the chronologically last retirement, whatever the list order', () => {
    const base = frozen({ probes: { recon: 2, survey: 0 } });
    const toN = launchProbe(base, 'recon', 'N'); // retires fast: one 3 LY lane = 60 s
    const both = launchProbe(toN, 'recon', 'E'); // retires later: two lanes then out of range
    const reversed = { ...both, activeProbes: [...both.activeProbes].reverse() };
    for (const state of [both, reversed]) {
      const done = advanceProbesBySeconds(deepFreeze(state), 100_000);
      expect(done.activeProbes).toEqual([]);
      expect(done.latestRetiredProbeNotice).toMatchObject({ direction: 'E', lastSystemId: 'c' });
    }
  });

  it('keeps flying probes while another retires', () => {
    const state = launchProbe(
      launched('recon', 'N', { probes: { recon: 1, survey: 1 } }),
      'survey',
      'E'
    );
    const next = advanceProbesBySeconds(deepFreeze(state), 240);
    expect(next.activeProbes.map((p) => p.tierId)).toEqual(['survey']);
    expect(next.latestRetiredProbeNotice).toMatchObject({ lastSystemId: 'n' });
  });

  it('leaves the previous notice in place when no probe retires', () => {
    const notice = {
      id: 'old',
      tierId: 'recon' as const,
      direction: 'N' as const,
      systemsRevealedCount: 1,
      lastSystemId: 'n',
      lastSystemName: 'N',
      reason: 'dead_end' as const,
    };
    const next = advanceProbesBySeconds(
      deepFreeze({ ...launched('recon', 'E'), latestRetiredProbeNotice: notice }),
      10
    );
    expect(next.latestRetiredProbeNotice).toBe(notice);
  });
});

// ── Reducer wiring ───────────────────────────────────────────────────────────

describe('reducer integration', () => {
  it('BUY_PROBE / LAUNCH_PROBE / DISMISS_PROBE_NOTICE run through gameReducer', () => {
    const docked = frozen({ gamePhase: 'SPACEPORT_WELCOME', credits: 100 });
    const bought = gameReducer(docked, { type: 'BUY_PROBE', payload: { tierId: 'recon' } });
    expect(bought.probes.recon).toBe(2);
    const sent = gameReducer(deepFreeze(bought), {
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon', direction: 'E' },
    });
    expect(sent.activeProbes).toHaveLength(1);
    const retired = advanceProbesBySeconds(deepFreeze(sent), 100_000);
    expect(retired.latestRetiredProbeNotice).not.toBeNull();
    const cleared = gameReducer(deepFreeze(retired), { type: 'DISMISS_PROBE_NOTICE' });
    expect(cleared.latestRetiredProbeNotice).toBeNull();
  });

  it('DISMISS_PROBE_NOTICE is a no-op when there is no notice', () => {
    const state = frozen();
    expect(dismissProbeNotice(state)).toBe(state);
    expect(gameReducer(state, { type: 'DISMISS_PROBE_NOTICE' })).toBe(state);
  });

  it('TICK advances probes in any phase (hub, spaceport, orbit)', () => {
    for (const gamePhase of ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME', 'ORBITING_BODY'] as const) {
      const start = deepFreeze(launched('recon', 'E', { gamePhase }));
      const next = gameReducer(start, {
        type: 'TICK',
        payload: { deltaMs: 320_000, deltaSeconds: 320 },
      });
      expect(next.revealedNodeIds).toContain('b');
    }
  });

  it('TICK carries probes through a multi-hop arrival into the retirement notice', () => {
    const start = deepFreeze(launched('recon', 'E'));
    const next = gameReducer(start, {
      type: 'TICK',
      payload: { deltaMs: 1_000_000, deltaSeconds: 1000 },
    });
    expect(next.latestRetiredProbeNotice?.reason).toBe('out_of_range');
    expect(next.activeProbes).toEqual([]);
  });

  it('TIME_SKIP_CLICK advances probes when it moves a phase timer', () => {
    const flying = launched('recon', 'E', {
      gamePhase: 'IN_TRANSIT',
      currentLocationId: 'sol',
    });
    const inTransit = deepFreeze({
      ...flying,
      activeHop: { fromNodeId: 'sol', toNodeId: 'n', remainingSeconds: 500, energyCost: 3 },
      activeProbes: [{ ...probeOf(flying), legRemainingSeconds: 5 }],
    });
    const next = gameReducer(inTransit, {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 10 },
    });
    expect(next.revealedNodeIds).toContain('b');
  });

  it('RESET_NEW_RUN and a fresh install clear probes and notices', () => {
    const dirty = frozen({
      probes: { recon: 3, survey: 2 },
      probeChartedEdgeIds: ['sol~b'],
      latestRetiredProbeNotice: {
        id: 'x',
        tierId: 'recon',
        direction: 'N',
        systemsRevealedCount: 0,
        lastSystemId: 'sol',
        lastSystemName: 'Sol',
        reason: 'dead_end',
      },
    });
    const reset = gameReducer(dirty, { type: 'RESET_NEW_RUN' });
    expect(reset.probes).toEqual({ recon: 0, survey: 0 });
    expect(reset.activeProbes).toEqual([]);
    expect(reset.latestRetiredProbeNotice).toBeNull();
    expect(reset.probeChartedEdgeIds).toEqual([]);
    const installed = gameReducer(
      { ...dirty, gamePhase: 'INSTALL_GATE' },
      {
        type: 'COMPLETE_INSTALL',
        payload: { isStandalone: true, existingRun: false },
      }
    );
    expect(installed.probes).toEqual({ recon: 0, survey: 0 });
    const resumed = gameReducer(
      { ...dirty, gamePhase: 'INSTALL_GATE' },
      {
        type: 'COMPLETE_INSTALL',
        payload: { isStandalone: true, existingRun: true },
      }
    );
    expect(resumed.probes).toEqual({ recon: 3, survey: 2 });
  });
});

// ── Offline progression ──────────────────────────────────────────────────────

describe('resolveOfflineProgression', () => {
  it('flies a probe through several legs while the app is closed', () => {
    const start = deepFreeze(launched('survey', 'E'));
    const resolution = resolveOfflineProgression(start, 1_000_000 + 3_600_000, 1_000_000);
    const { state } = resolution;
    expect(state.activeProbes).toEqual([]);
    expect(state.revealedNodeIds).toEqual(expect.arrayContaining(['sol', 'b', 'c', 'd']));
    expect(state.latestRetiredProbeNotice).toMatchObject({
      tierId: 'survey',
      reason: 'dead_end',
      lastSystemId: 'd',
    });
    expect(state.elapsedSeconds).toBe(3600);
  });

  it('leaves a short absence mid-flight', () => {
    const start = deepFreeze(launched('recon', 'E'));
    const { state } = resolveOfflineProgression(start, 1_030_000, 1_000_000);
    expect(probeOf(state).legRemainingSeconds).toBe(290);
  });

  it('matches the live tick result for the same elapsed time', () => {
    const start = deepFreeze(launched('survey', 'E'));
    const offline = resolveOfflineProgression(start, 1_000_000 + 400_000, 1_000_000).state;
    const live = gameReducer(start, {
      type: 'TICK',
      payload: { deltaMs: 400_000, deltaSeconds: 400 },
    });
    expect(offline.revealedNodeIds).toEqual(live.revealedNodeIds);
    expect(offline.latestRetiredProbeNotice).toEqual(live.latestRetiredProbeNotice);
  });
});

// ── Real generated universe ──────────────────────────────────────────────────

describe('probes on a generated universe', () => {
  const REAL: GameState = deepFreeze({
    ...createInitialGameState('probe-real-universe'),
    gamePhase: 'STAR_SYSTEM_HUB' as const,
    probes: { recon: 8, survey: 8 },
  });
  const real = (): GameState => REAL;

  it.each(PROBE_TIER_IDS)('%s probes always retire cleanly in every direction', (tierId) => {
    for (const direction of PROBE_DIRECTIONS) {
      const start = real();
      if (getProbeLaunchBlocker(start, tierId, direction) !== null) continue;
      const done = advanceProbesBySeconds(
        deepFreeze(launchProbe(start, tierId, direction)),
        1_000_000
      );
      expect(done.activeProbes).toEqual([]);
      expect(done.latestRetiredProbeNotice).toMatchObject({ tierId, direction });
      expect(done.latestRetiredProbeNotice?.systemsRevealedCount).toBeGreaterThanOrEqual(1);
      for (const id of done.scannedSystemIds) expect(done.revealedNodeIds).toContain(id);
      for (const id of done.revealedNodeIds) expect(done.universeNodes[id]).toBeDefined();
    }
  });

  it('is fully deterministic for a given seed', () => {
    const run = (): GameState =>
      advanceProbesBySeconds(deepFreeze(launchProbe(real(), 'survey', 'E')), 1_000_000);
    expect(run()).toEqual(run());
  });
});
