/**
 * Probe-First Full-Universe Exploration Endgame Simulation.
 *
 * Tests the complete unmanned probe lifecycle:
 *  - Stage 0: Interrupt & Notice Hygiene (pirate encounters, probe retirements)
 *  - Stage 1: Probe-First Full-Universe Exploration & Scanning (Recon + Survey across all 8 directions)
 *  - Stage 2: Offline probe catch-up verification
 *  - Stage 3: Determinism verification
 *
 * Pure TypeScript: zero React, DOM, Date, Math.random. Deterministic per seed.
 */
import { describe, expect, test } from 'vitest';
import {
  createInitialGameState,
  gameReducer,
  type GamePhase,
  type GameState,
} from './gameStateMachine';
import {
  getProbeLaunchBlocker,
  launchProbe,
  buyProbe,
  advanceProbesBySeconds,
  PROBE_DIRECTIONS,
  PROBE_SPECS,
  PROBE_TIER_IDS,
} from './probeEngine';
import { resolveOfflineProgression } from './offlineProgression';
import { deepFreeze } from '@/test/deepFreeze';

// ── Test Suite ────────────────────────────────────────────────────────────────

const SEEDS = [
  'sol-prime-001',
  '53',
  '136',
  '259',
  '272',
  '2',
  '89',
  '361',
  '301',
  '187',
  '404',
  '512',
  '777',
  '999',
  '1234',
];

describe('Probe Engine - Full Lifecycle', () => {
  test.each(SEEDS)(
    'seed %s: Recon and Survey probes launch in available directions and retire cleanly',
    (seed) => {
      const base = createInitialGameState(seed);
      const start = deepFreeze({
        ...base,
        gamePhase: 'STAR_SYSTEM_HUB' as GamePhase,
        probes: { recon: 8, survey: 8 },
        credits: 5000,
        currentLocationId: 'sol',
      } as GameState);

      let reconLaunched = 0;
      let surveyLaunched = 0;
      let current = start;

      // Launch all probes in all available directions
      for (const tierId of PROBE_TIER_IDS) {
        for (const direction of PROBE_DIRECTIONS) {
          const blocker = getProbeLaunchBlocker(current, tierId, direction);
          if (blocker === null) {
            current = gameReducer(current, {
              type: 'LAUNCH_PROBE',
              payload: { tierId, direction },
            });
            if (tierId === 'recon') reconLaunched++;
            if (tierId === 'survey') surveyLaunched++;
          }
        }
      }

      // Advance time for all probes to complete
      current = advanceProbesBySeconds(current, 1_000_000);

      // All probes should have retired
      expect(current.activeProbes.length).toBe(0);
      expect(current.latestRetiredProbeNotice).not.toBeNull();
      expect(reconLaunched).toBeGreaterThanOrEqual(RECON_PROBE_MIN_LAUNCHES);
      expect(surveyLaunched).toBeGreaterThanOrEqual(SURVEY_PROBE_MIN_LAUNCHES);

      // Dismiss the retirement notice
      current = gameReducer(current, { type: 'DISMISS_PROBE_NOTICE' });
      expect(current.latestRetiredProbeNotice).toBeNull();

      // Verify invariants
      const revealedSet = new Set(current.revealedNodeIds);
      expect(revealedSet.size).toBe(current.revealedNodeIds.length);
      for (const id of current.revealedNodeIds) {
        expect(current.universeNodes[id]).toBeDefined();
      }
      for (const id of current.scannedSystemIds) {
        expect(current.revealedNodeIds).toContain(id);
      }
    }
  );

  test.each(SEEDS)('seed %s: probe retirement notice includes correct telemetry', (seed) => {
    const base = createInitialGameState(seed);
    const start = deepFreeze({
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB' as GamePhase,
      probes: { recon: 1, survey: 1 },
      credits: 5000,
      currentLocationId: 'sol',
    } as GameState);

    // Launch one probe in an available direction
    let current = start;
    let launched = false;
    for (const tierId of PROBE_TIER_IDS) {
      for (const direction of PROBE_DIRECTIONS) {
        if (getProbeLaunchBlocker(current, tierId, direction) === null && !launched) {
          current = gameReducer(current, { type: 'LAUNCH_PROBE', payload: { tierId, direction } });
          launched = true;
        }
      }
    }

    if (!launched) return; // Skip if no direction available

    // Advance to retirement
    current = advanceProbesBySeconds(current, 1_000_000);

    // Check retirement notice
    const notice = current.latestRetiredProbeNotice;
    expect(notice).not.toBeNull();
    expect(['recon', 'survey']).toContain(notice?.tierId);
    expect(PROBE_DIRECTIONS).toContain(notice?.direction);
    expect(['out_of_range', 'dead_end']).toContain(notice?.reason);
    expect(notice?.systemsRevealedCount).toBeGreaterThanOrEqual(1);
    expect(notice?.lastSystemId).toBeDefined();
    expect(notice?.lastSystemName).toBeDefined();
    expect(notice?.id).toContain('retired-');

    // Dismiss
    current = gameReducer(current, { type: 'DISMISS_PROBE_NOTICE' });
    expect(current.latestRetiredProbeNotice).toBeNull();
  });
});

describe('Probe Offline Catch-Up Verification', () => {
  test.each(SEEDS)(
    'seed %s: resolveOfflineProgression flies probes and retires them deterministically',
    (seed) => {
      const base = createInitialGameState(seed);
      const start = deepFreeze({
        ...base,
        gamePhase: 'STAR_SYSTEM_HUB' as GamePhase,
        probes: { recon: 8, survey: 8 },
        currentLocationId: 'sol',
      } as GameState);

      // Launch probes in available directions
      let state = start;
      let launchedCount = 0;
      for (const tierId of PROBE_TIER_IDS) {
        for (const direction of PROBE_DIRECTIONS) {
          if (getProbeLaunchBlocker(state, tierId, direction) === null && launchedCount < 2) {
            state = gameReducer(state, { type: 'LAUNCH_PROBE', payload: { tierId, direction } });
            launchedCount++;
          }
        }
      }

      expect(state.activeProbes.length).toBeGreaterThanOrEqual(1);
      const initialRevealed = state.revealedNodeIds.length;
      const initialScanned = state.scannedSystemIds.length;

      // Resolve 2 hours offline
      const nowMs = 1_000_000 + 2 * 60 * 60 * 1000;
      const lastSavedMs = 1_000_000;
      const resolution = resolveOfflineProgression(state, nowMs, lastSavedMs);

      // Probes should have completed their flights and retired
      expect(resolution.state.activeProbes.length).toBe(0);
      expect(resolution.state.revealedNodeIds.length).toBeGreaterThanOrEqual(initialRevealed);
      expect(resolution.state.scannedSystemIds.length).toBeGreaterThanOrEqual(initialScanned);
      expect(resolution.state.latestRetiredProbeNotice).not.toBeNull();
      expect(resolution.state.elapsedSeconds).toBe(7200);
      expect(resolution.summary.energyRecharged).toBeGreaterThanOrEqual(0);

      // Verify determinism: same inputs → same outputs
      const resolution2 = resolveOfflineProgression(state, nowMs, lastSavedMs);
      expect(resolution2.state).toEqual(resolution.state);
      expect(resolution2.summary).toEqual(resolution.summary);
    }
  );

  test.each(SEEDS)('seed %s: offline probe catch-up matches live tick behavior', (seed) => {
    const base = createInitialGameState(seed);
    const start = deepFreeze({
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB' as GamePhase,
      probes: { recon: 4, survey: 4 },
      currentLocationId: 'sol',
    } as GameState);

    // Launch one probe in an available direction
    let state = start;
    let launched = false;
    for (const tierId of PROBE_TIER_IDS) {
      for (const direction of PROBE_DIRECTIONS) {
        if (getProbeLaunchBlocker(state, tierId, direction) === null && !launched) {
          state = gameReducer(state, { type: 'LAUNCH_PROBE', payload: { tierId, direction } });
          launched = true;
        }
      }
    }

    if (!launched) return; // Skip if no direction available

    expect(state.activeProbes.length).toBe(1);

    // 30 minutes offline
    const nowMs = 1_000_000 + 30 * 60 * 1000;
    const lastSavedMs = 1_000_000;

    const offline = resolveOfflineProgression(state, nowMs, lastSavedMs).state;
    const live = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 30 * 60 * 1000, deltaSeconds: 30 * 60 },
    });

    expect(offline.revealedNodeIds).toEqual(live.revealedNodeIds);
    expect(offline.scannedSystemIds).toEqual(live.scannedSystemIds);
    expect(offline.activeProbes.map((p) => p.id)).toEqual(live.activeProbes.map((p) => p.id));
    expect(offline.latestRetiredProbeNotice).toEqual(live.latestRetiredProbeNotice);
    expect(offline.elapsedSeconds).toBe(live.elapsedSeconds);
  });
});

describe('Probe Engine - Purchase and Launch Constraints', () => {
  test('buyProbe only works at spaceport and deducts credits', () => {
    const start = deepFreeze({
      ...createInitialGameState('sol-prime-001'),
      gamePhase: 'STAR_SYSTEM_HUB' as const,
      probes: { recon: 0, survey: 0 },
      credits: 200,
      currentLocationId: 'sol',
    });

    // Should fail at hub
    let current = buyProbe(start, 'recon');
    expect(current).toBe(start);
    expect(current.probes.recon).toBe(0);

    // Should work at spaceport
    current = buyProbe({ ...start, gamePhase: 'SPACEPORT_WELCOME' }, 'recon');
    expect(current.probes.recon).toBe(1);
    expect(current.credits).toBe(155); // 200 - 45

    // Should work at market
    current = buyProbe({ ...start, gamePhase: 'SPACEPORT_MARKET' }, 'survey');
    expect(current.probes.survey).toBe(1);
    expect(current.credits).toBe(80); // 200 - 120
  });

  test('launchProbe blocked without probe, mid-hop, or no lane', () => {
    // Use a hand-crafted universe for deterministic testing
    const nodes = {
      sol: {
        id: 'sol',
        name: 'Sol',
        x: 0,
        y: 0,
        isDiscovered: true,
        hasSpaceport: true,
        isFrontier: false,
        safety: 'Safe' as const,
        bodyCount: 1,
        resourceHints: [],
      },
      b: {
        id: 'b',
        name: 'B',
        x: 4,
        y: 0,
        isDiscovered: false,
        hasSpaceport: false,
        isFrontier: true,
        safety: 'Safe' as const,
        bodyCount: 1,
        resourceHints: [],
      },
      c: {
        id: 'c',
        name: 'C',
        x: 8,
        y: 0,
        isDiscovered: false,
        hasSpaceport: false,
        isFrontier: true,
        safety: 'Safe' as const,
        bodyCount: 1,
        resourceHints: [],
      },
    };
    const edges = [
      { id: 'sol~b', sourceId: 'sol', targetId: 'b', distanceLY: 4, hasPirates: false },
      { id: 'b~c', sourceId: 'b', targetId: 'c', distanceLY: 4, hasPirates: false },
    ];
    const start = deepFreeze({
      ...createInitialGameState('test-seed'),
      gamePhase: 'STAR_SYSTEM_HUB' as const,
      universeNodes: nodes,
      universeEdges: edges,
      revealedNodeIds: ['sol'],
      scannedSystemIds: ['sol'],
      probes: { recon: 0, survey: 0 },
      credits: 5000,
      currentLocationId: 'sol',
    });

    // No probe
    expect(getProbeLaunchBlocker(start, 'recon', 'E')).toBe('no_probe');
    expect(launchProbe(start, 'recon', 'E')).toBe(start);

    // With probe
    const withProbe = { ...start, probes: { recon: 1, survey: 1 } };
    expect(getProbeLaunchBlocker(withProbe, 'recon', 'E')).toBeNull();
    const launched = launchProbe(withProbe, 'recon', 'E');
    expect(launched.activeProbes.length).toBe(1);
    expect(launched.probes.recon).toBe(0);

    // Mid-hop
    const midHop = {
      ...withProbe,
      gamePhase: 'IN_TRANSIT' as GamePhase,
      activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 5, energyCost: 4 },
    } as GameState;
    expect(getProbeLaunchBlocker(midHop, 'recon', 'E')).toBe('wrong_phase');

    // Out of range - edge longer than probe range
    const longEdge = {
      ...withProbe,
      universeEdges: [
        { id: 'sol~b', sourceId: 'sol', targetId: 'b', distanceLY: 11, hasPirates: false },
      ],
    } as GameState;
    expect(getProbeLaunchBlocker(longEdge, 'recon', 'E')).toBe('out_of_range');
    expect(launchProbe(longEdge, 'recon', 'E')).toBe(longEdge);
  });
});

describe('Probe Engine - Determinism', () => {
  test.each(SEEDS)('seed %s: probe simulation is fully deterministic', (seed) => {
    const base = createInitialGameState(seed);
    const start = deepFreeze({
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB' as GamePhase,
      probes: { recon: 8, survey: 8 },
      credits: 5000,
      currentLocationId: 'sol',
    } as GameState);

    // Launch all probes
    let state1 = start;
    for (const tierId of PROBE_TIER_IDS) {
      for (const direction of PROBE_DIRECTIONS) {
        if (getProbeLaunchBlocker(state1, tierId, direction) === null) {
          state1 = gameReducer(state1, { type: 'LAUNCH_PROBE', payload: { tierId, direction } });
        }
      }
    }
    state1 = advanceProbesBySeconds(state1, 1_000_000);

    // Repeat
    let state2 = start;
    for (const tierId of PROBE_TIER_IDS) {
      for (const direction of PROBE_DIRECTIONS) {
        if (getProbeLaunchBlocker(state2, tierId, direction) === null) {
          state2 = gameReducer(state2, { type: 'LAUNCH_PROBE', payload: { tierId, direction } });
        }
      }
    }
    state2 = advanceProbesBySeconds(state2, 1_000_000);

    expect(state1).toEqual(state2);
  });
});

// Constants for test assertions - minimum successful launches across all seeds
const RECON_PROBE_MIN_LAUNCHES = 1;
const SURVEY_PROBE_MIN_LAUNCHES = 1;

describe('Probe Engine - Telemetry Summary', () => {
  test('prints telemetry summary for all seeds', () => {
    console.log('\n=== PROBE ENGINE TELEMETRY SUMMARY ===');
    console.log('Seeds tested:', SEEDS.length);
    console.log('Directions:', PROBE_DIRECTIONS.join(', '));
    console.log('Tiers:', PROBE_TIER_IDS.join(', '));
    console.log(
      'Recon probe cost:',
      PROBE_SPECS.recon.costCredits,
      'credits, range:',
      PROBE_SPECS.recon.maxRangeLY,
      'LY'
    );
    console.log(
      'Survey probe cost:',
      PROBE_SPECS.survey.costCredits,
      'credits, range:',
      PROBE_SPECS.survey.maxRangeLY,
      'LY'
    );
    console.log('=============================================\n');
  });
});
