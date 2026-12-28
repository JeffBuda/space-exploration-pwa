import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { ActiveProbe, LostProbe, RetiredProbeNotice } from '@/engine/probe.types';
import { deepFreeze } from '@/test/deepFreeze';
import {
  buildProbeMarkers,
  buildProbesView,
  formatProbeDiscovery,
  formatProbeLaunch,
  formatProbeNotice,
  formatProbePurchase,
  getLaunchError,
  getBearingPreview,
  formatProbeHoldSummary,
  probeNameResolver,
  probeLabel,
  plural,
} from './probeView';

const NOTICE: RetiredProbeNotice = {
  id: 'retired-p1',
  tierId: 'recon_mk2',
  direction: 'NE',
  systemsRevealedCount: 3,
  bodiesScannedCount: 5,
  elementsCatalogedCount: 4,
  lastSystemId: 'sys-4',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

const FLYING: ActiveProbe = {
  id: 'p1',
  seqId: 1,
  tierId: 'recon_mk1',
  direction: 'E',
  resolvedDirection: 'E',
  status: 'traveling',
  originNodeId: 'sol',
  currentNodeId: 'sol',
  legToNodeId: 'b',
  legEdgeId: 'sol~b',
  legDistanceLY: 4,
  legRemainingSeconds: 40,
  remainingRangeLY: 10,
  maxRangeLY: 40,
  visitedNodeIds: ['sol'],
  discoveredCount: 0,
  bodiesScannedCount: 0,
  elementsCatalogedCount: 0,
  turnIndex: 0,
  scriptName: 'Recon Default',
  source: '',
  lastVerifiedSnapshot: '',
  memory: {},
  rng: { words: [], index: 0 },
  fault: null,
  logs: [],
};

describe('probe wording', () => {
  it('words a retirement exactly like the help-slot report', () => {
    expect(formatProbeNotice(NOTICE)).toBe(
      'Recon Probe Mk II (NE) lost contact at Kepler after mapping 3 systems (5 bodies scanned, 4 elements cataloged).'
    );
    expect(
      formatProbeNotice({
        ...NOTICE,
        tierId: 'recon_mk1',
        systemsRevealedCount: 1,
        bodiesScannedCount: 0,
        elementsCatalogedCount: 0,
      })
    ).toBe('Recon Probe Mk I (NE) lost contact at Kepler after mapping 1 system.');
  });

  it('words purchases, launches and discoveries for the Captain’s Log', () => {
    expect(formatProbePurchase('recon_mk1')).toBe('Bought Recon Probe Mk I (45 CR)');
    expect(formatProbeLaunch('recon_mk2', 'SW')).toBe('Launched Recon Probe Mk II toward SW');
    expect(formatProbeDiscovery(2)).toBe('Probe charted 2 systems');
    expect(formatProbeDiscovery(1)).toBe('Probe charted 1 system');
  });

  it('resolves legacy pre-Phase-1 tier ids (recon/survey) and falls back for unknown ids', () => {
    expect(formatProbePurchase('recon')).toBe('Bought Recon Probe Mk I (45 CR)');
    expect(formatProbePurchase('survey')).toBe('Bought Recon Probe Mk II (110 CR)');
    expect(formatProbePurchase('unknown_tier')).toBe('Bought Recon Probe');
    expect(formatProbeLaunch('recon', 'NE')).toBe('Launched Recon Probe Mk I toward NE');
    expect(formatProbeLaunch('survey', 'S')).toBe('Launched Recon Probe Mk II toward S');
    expect(formatProbeLaunch('unknown_tier', '')).toBe('Launched Recon Probe');
    expect(
      formatProbeNotice({
        ...NOTICE,
        tierId: 'recon' as unknown as RetiredProbeNotice['tierId'],
      })
    ).toContain('Recon Probe Mk I (NE) lost contact at Kepler');
    expect(
      formatProbeNotice({
        ...NOTICE,
        tierId: 'survey' as unknown as RetiredProbeNotice['tierId'],
      })
    ).toContain('Recon Probe Mk II (NE) lost contact at Kepler');
    const [legacyMarker] = buildProbeMarkers([
      { ...FLYING, tierId: 'unknown' as unknown as ActiveProbe['tierId'] },
    ]);
    expect(legacyMarker.progressRatio).toBe(0.5);
  });

  it('names the probe in a notice, a launch and a discovery when it has a name', () => {
    expect(formatProbeNotice({ ...NOTICE, name: 'Magellan-1' })).toBe(
      'Magellan-1 (Recon Probe Mk II, NE) lost contact at Kepler after mapping 3 systems (5 bodies scanned, 4 elements cataloged).'
    );
    expect(formatProbeLaunch('recon_mk2', 'SW', 'Cook-2')).toBe(
      'Launched Cook-2 (Recon Probe Mk II) toward SW'
    );
    expect(formatProbeDiscovery(2, 'Cook-2')).toBe('Cook-2 charted 2 systems');
  });

  it('labels a probe by name, or by its number when it was launched before names', () => {
    expect(probeLabel({ name: 'Cook-1', seqId: 3 })).toBe('Cook-1');
    expect(probeLabel({ seqId: 3 })).toBe('Probe 3');
    expect(plural(1, 'body', 'bodies')).toBe('1 body');
    expect(plural(2, 'body', 'bodies')).toBe('2 bodies');
  });
});

describe('buildProbeMarkers', () => {
  it('projects progress along the leg and the remaining range', () => {
    // 4 LY × 20 s/LY = 80 s leg; 40 s left → halfway. Range 10 − 2 LY flown = 8.
    const [marker] = buildProbeMarkers([FLYING]);
    expect(marker).toMatchObject({
      id: 'p1',
      tierId: 'recon_mk1',
      fromNodeId: 'sol',
      toNodeId: 'b',
      progressRatio: 0.5,
      remainingLY: 8,
      name: 'Probe 1',
      faulted: false,
      etaSeconds: 40,
    });
  });

  it('carries the name, findings counts and fault flag the map label needs', () => {
    const [marker] = buildProbeMarkers([
      {
        ...FLYING,
        name: 'Aldrin-1',
        discoveredCount: 2,
        bodiesScannedCount: 5,
        elementsCatalogedCount: 3,
        status: 'faulted',
      },
    ]);
    expect(marker).toMatchObject({
      name: 'Aldrin-1',
      faulted: true,
      systemsCount: 2,
      bodiesCount: 5,
      elementsCount: 3,
    });
  });

  it('clamps progress to the leg and the range at zero', () => {
    const [done] = buildProbeMarkers([{ ...FLYING, legRemainingSeconds: -5, remainingRangeLY: 1 }]);
    expect(done.progressRatio).toBe(1);
    expect(done.remainingLY).toBe(0);
    const [fresh] = buildProbeMarkers([{ ...FLYING, legRemainingSeconds: 999 }]);
    expect(fresh.progressRatio).toBe(0);
  });
});

describe('buildProbesView', () => {
  const state = (o: Partial<GameState> = {}): GameState =>
    deepFreeze({
      ...createInitialGameState('probe-view-seed'),
      gamePhase: 'STAR_SYSTEM_HUB',
      ...o,
    });

  it('dispatches buy / launch / dismiss actions', () => {
    const dispatch = vi.fn<GameDispatch>();
    const view = buildProbesView(state({ latestRetiredProbeNotice: NOTICE }), dispatch);
    view.trade.onBuy('recon_mk2');
    view.launch.onLaunch('recon_mk1', 'N');
    view.report?.onDismiss();
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'recon_mk2' } },
      { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: 'N' } },
      { type: 'DISMISS_PROBE_NOTICE' },
    ]);
    expect(view.report?.message).toBe(formatProbeNotice(NOTICE));
  });

  it('exposes inventory, in-flight count and no report without a notice', () => {
    const view = buildProbesView(
      state({
        probes: { recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 },
        activeProbes: [FLYING],
        credits: 77,
      }),
      vi.fn()
    );
    expect(view.trade).toMatchObject({
      credits: 77,
      owned: { recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 },
    });
    expect(view.launch.activeCount).toBe(1);
    expect(view.launch.nextName).toBe('Aldrin-1');
    expect(view.markers).toHaveLength(1);
    expect(view.report).toBeNull();
  });
});

describe('getLaunchError', () => {
  it('explains each blocker and is null when launchable', () => {
    const none = state0({ probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 } });
    expect(getLaunchError(none, 'recon_mk1', 'N')).toMatch(/Buy one at a Spaceport/);
    const ready = state0({ probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } });
    const open = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).filter(
      (d) => getLaunchError(ready, 'recon_mk1', d) === null
    );
    expect(open.length).toBeGreaterThan(0);
    const midHop = state0({
      probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
      activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 5, energyCost: 1 },
    });
    expect(getLaunchError(midHop, 'recon_mk1', 'N')).toMatch(/mid-hop/);
  });
});

function state0(o: Partial<GameState> = {}): GameState {
  return deepFreeze({
    ...createInitialGameState('probe-view-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    ...o,
  });
}

describe('getBearingPreview', () => {
  it('says there is no lane at all when nothing leaves the system', () => {
    expect(getBearingPreview(state0({ universeEdges: [] }), 'recon_mk1', 'N')).toEqual({
      kind: 'none',
      resolved: 'N',
    });
  });

  it('tells a heading with its own lane from one that falls back to another', () => {
    const kinds = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).map(
      (d) => getBearingPreview(state0(), 'recon_mk1', d).kind
    );
    expect(kinds).toContain('lane');
    expect(kinds).not.toContain('none');
  });
});

describe('probeNameResolver', () => {
  const named = { ...FLYING, id: 'probe-1-recon_mk1-E', name: 'Aldrin-1' };
  const lost = { id: 'probe-2-recon_mk1-N', seqId: 2, name: 'Cook-1' } as unknown as LostProbe;
  const resolve = probeNameResolver({ activeProbes: [named], lostProbes: [lost] });

  it('names probes in the fleet and probes that lost contact', () => {
    expect(resolve('probe-1-recon_mk1-E')).toBe('Aldrin-1');
    expect(resolve('probe-2-recon_mk1-N')).toBe('Cook-1');
  });

  it('calls a probe it no longer knows by its number, and ignores ids that are no probe’s', () => {
    expect(resolve('probe-7-recon_mk1-S')).toBe('Probe 7');
    expect(resolve('mystery')).toBeUndefined();
  });
});

describe('formatProbeHoldSummary', () => {
  it('says how many of each class are aboard and how many are flying', () => {
    expect(formatProbeHoldSummary({ recon_mk1: 2, recon_mk2: 0, recon_mk3: 1 }, 3)).toBe(
      'Probes aboard: Mk I ×2 · Mk II ×0 · Mk III ×1 · 3 in flight'
    );
  });
});
