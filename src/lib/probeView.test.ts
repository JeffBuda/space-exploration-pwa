import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import type { ActiveProbe, RetiredProbeNotice } from '@/engine/probe.types';
import { deepFreeze } from '@/test/deepFreeze';
import {
  buildProbeMarkers,
  buildProbesView,
  formatProbeDiscovery,
  formatProbeLaunch,
  formatProbeNotice,
  formatProbePurchase,
  getLaunchError,
  PROBE_DIRECTION_OPTIONS,
} from './probeView';

const NOTICE: RetiredProbeNotice = {
  id: 'retired-p1',
  tierId: 'survey',
  direction: 'NE',
  systemsRevealedCount: 3,
  lastSystemId: 'sys-4',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

const FLYING: ActiveProbe = {
  id: 'p1',
  tierId: 'recon',
  direction: 'E',
  originNodeId: 'sol',
  currentNodeId: 'sol',
  legToNodeId: 'b',
  legEdgeId: 'sol~b',
  legDistanceLY: 4,
  legRemainingSeconds: 40,
  remainingRangeLY: 10,
  visitedNodeIds: ['sol'],
  discoveredCount: 0,
};

describe('probe wording', () => {
  it('words a retirement exactly like the help-slot report', () => {
    expect(formatProbeNotice(NOTICE)).toBe(
      'Survey Probe (NE) lost contact at Kepler after mapping 3 systems.'
    );
    expect(formatProbeNotice({ ...NOTICE, tierId: 'recon', systemsRevealedCount: 1 })).toBe(
      'Recon Probe (NE) lost contact at Kepler after mapping 1 system.'
    );
  });

  it('words purchases, launches and discoveries for the Captain’s Log', () => {
    expect(formatProbePurchase('recon')).toBe('Bought Recon Probe (45 CR)');
    expect(formatProbeLaunch('survey', 'SW')).toBe('Launched Survey Probe toward SW');
    expect(formatProbeDiscovery(2)).toBe('Probe charted 2 systems');
    expect(formatProbeDiscovery(1)).toBe('Probe charted 1 system');
  });

  it('offers the eight compass headings as picker options', () => {
    expect(PROBE_DIRECTION_OPTIONS.map((o) => o.value)).toEqual([
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SW',
      'W',
      'NW',
    ]);
  });
});

describe('buildProbeMarkers', () => {
  it('projects progress along the leg and the remaining range', () => {
    // 4 LY × 20 s/LY = 80 s leg; 40 s left → halfway. Range 10 − 2 LY flown = 8.
    const [marker] = buildProbeMarkers([FLYING]);
    expect(marker).toMatchObject({
      id: 'p1',
      tierId: 'recon',
      fromNodeId: 'sol',
      toNodeId: 'b',
      progressRatio: 0.5,
      remainingLY: 8,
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
    view.trade.onBuy('survey');
    view.launch.onLaunch('recon', 'N');
    view.report?.onDismiss();
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'survey' } },
      { type: 'LAUNCH_PROBE', payload: { tierId: 'recon', direction: 'N' } },
      { type: 'DISMISS_PROBE_NOTICE' },
    ]);
    expect(view.report?.message).toBe(formatProbeNotice(NOTICE));
  });

  it('exposes inventory, in-flight count and no report without a notice', () => {
    const view = buildProbesView(
      state({ probes: { recon: 2, survey: 1 }, activeProbes: [FLYING], credits: 77 }),
      vi.fn()
    );
    expect(view.trade).toMatchObject({ credits: 77, owned: { recon: 2, survey: 1 } });
    expect(view.launch.activeCount).toBe(1);
    expect(view.markers).toHaveLength(1);
    expect(view.report).toBeNull();
  });
});

describe('getLaunchError', () => {
  it('explains each blocker and is null when launchable', () => {
    const none = state0({ probes: { recon: 0, survey: 0 } });
    expect(getLaunchError(none, 'recon', 'N')).toMatch(/Buy one at a Spaceport/);
    const ready = state0({ probes: { recon: 1, survey: 0 } });
    const open = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).filter(
      (d) => getLaunchError(ready, 'recon', d) === null
    );
    const closed = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).find(
      (d) => getLaunchError(ready, 'recon', d) !== null
    );
    expect(open.length).toBeGreaterThan(0);
    if (closed) {
      expect(getLaunchError(ready, 'recon', closed)).toMatch(
        /No hyperlane leaves Sol|beyond this probe/
      );
    }
    const midHop = state0({
      probes: { recon: 1, survey: 0 },
      activeHop: { fromNodeId: 'sol', toNodeId: 'b', remainingSeconds: 5, energyCost: 1 },
    });
    expect(getLaunchError(midHop, 'recon', 'N')).toMatch(/mid-hop/);
  });
});

function state0(o: Partial<GameState>): GameState {
  return deepFreeze({
    ...createInitialGameState('probe-view-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    ...o,
  });
}
