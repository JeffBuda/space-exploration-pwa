import { describe, expect, it, vi, type Mock } from 'vitest';
import { walk } from '@/test/autopilotWalk';
import type { GameState } from '@/engine/gameStateMachine';
import type { GameAction } from '@/engine/gameStateMachine.types';
import type { DrawerTabId } from '@/lib/featureFlags';
import { nextObjective, type Objective } from '@/playkit/autopilot/objective';
import {
  destinationHandler,
  resolveAwayNextStrip,
  resolveNextStrip,
  resolveStripTap,
  type StripHandlers,
} from './nextStrip';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { MINIGAME_DEFS } from '@/minigames';

function spyHandlers(): StripHandlers & {
  dispatched: GameAction[];
  openPanel: Mock<(panel: DrawerTabId) => void>;
  showMap: Mock<() => void>;
  selectHubBody: Mock<(bodyId: string) => void>;
} {
  const dispatched: GameAction[] = [];
  return {
    dispatched,
    dispatch: (action) => dispatched.push(action),
    openPanel: vi.fn(),
    showMap: vi.fn(),
    selectHubBody: vi.fn(),
  };
}

/** First state along the autopilot walk whose objective satisfies `match`. */
function findState(seed: string, match: (o: Objective, s: GameState) => boolean): GameState {
  let found: GameState | undefined;
  walk(
    seed,
    (state) => {
      if (!found && match(nextObjective(state), state)) found = state;
    },
    900
  );
  if (!found) throw new Error('no matching state in walk');
  return found;
}

describe('resolveNextStrip', () => {
  it('names a step for every state the autopilot visits, never an id or raw float', () => {
    const phases = new Set<string>();
    walk(
      '53',
      (state) => {
        const strip = resolveNextStrip(state, spyHandlers());
        if (state.gamePhase === 'INSTALL_GATE') return expect(strip).toBeUndefined();
        expect(strip?.title.length).toBeGreaterThan(0);
        expect(strip?.detail).not.toMatch(/\d+\.\d{2,}/);
        phases.add(state.gamePhase);
      },
      600
    );
    expect(phases.size).toBeGreaterThan(5);
  });

  it('carries an elaboration for the next step', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const strip = resolveNextStrip(state, spyHandlers());
    expect(strip?.explanation?.length).toBeGreaterThan(0);
    expect(strip?.missionConnection?.length).toBeGreaterThan(0);
    expect(strip?.primaryLabel?.length).toBeGreaterThan(0);
  });

  it('is hidden on the install gate', () => {
    const state = { ...findState('53', () => true), gamePhase: 'INSTALL_GATE' as const };
    expect(resolveNextStrip(state, spyHandlers())).toBeUndefined();
  });

  it('names systems instead of ids when the step is a trip', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const strip = resolveNextStrip(state, spyHandlers());
    const names = Object.values(state.universeNodes).map((n) => n.name);
    expect(names.some((name) => strip?.title.includes(name))).toBe(true);
  });
});

describe('resolveAwayNextStrip (Welcome Back button)', () => {
  it('offers a non-trip next step to the sheet', () => {
    const state = findState(
      '53',
      (o, s) => o.kind !== 'TRAVEL_TO' && s.gamePhase !== 'INSTALL_GATE'
    );
    expect(resolveAwayNextStrip(state, spyHandlers())?.title).toBe(
      resolveNextStrip(state, spyHandlers())?.title
    );
  });

  it('leaves a trip to the HUD strip only', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    expect(resolveAwayNextStrip(state, spyHandlers())).toBeUndefined();
    expect(resolveNextStrip(state, spyHandlers())?.title).toBeDefined();
  });

  it('never offers the end-game step (Screenshot your run) to the sheet', () => {
    const state = { ...findState('53', () => true), gamePhase: 'END_GAME' as const };
    expect(resolveNextStrip(state, spyHandlers())?.title).toBe('Screenshot your run');
    expect(resolveAwayNextStrip(state, spyHandlers())).toBeUndefined();
  });
});

describe('destinationHandler (Where next? Go)', () => {
  it('does exactly what a Next strip trip tap does for the same destination', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const objective = nextObjective(state);
    if (objective.kind !== 'TRAVEL_TO') throw new Error('expected a trip');
    const viaStrip = spyHandlers();
    resolveNextStrip(state, viaStrip)?.onPress?.();
    const viaGo = spyHandlers();
    destinationHandler(state, viaGo)(objective.nodeId);
    expect(viaGo.dispatched).toEqual(viaStrip.dispatched);
    expect(viaGo.showMap).toHaveBeenCalledTimes(1);
    expect(viaGo.dispatched.every((a) => a.type !== 'ENGAGE_WARP')).toBe(true);
  });
});

describe('Next strip taps', () => {
  it('a trip plots the route along known lanes, opens the Map and never warps', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const handlers = spyHandlers();
    resolveNextStrip(state, handlers)?.onPress?.();
    const after = handlers.dispatched.reduce(gameReducer, state);
    const objective = nextObjective(state);
    if (objective.kind !== 'TRAVEL_TO') throw new Error('expected a trip');
    expect(after.activeRoute.at(-1)).toBe(objective.nodeId);
    expect(after.gamePhase).toBe(state.gamePhase);
    expect(handlers.dispatched.every((a) => a.type !== 'ENGAGE_WARP')).toBe(true);
    expect(handlers.showMap).toHaveBeenCalledTimes(1);
  });

  it('replaces a different plotted route instead of appending to it', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const handlers = spyHandlers();
    const stale: GameState = { ...state, activeRoute: ['elsewhere'] };
    resolveNextStrip(stale, handlers)?.onPress?.();
    expect(handlers.dispatched[0]).toEqual({ type: 'CLEAR_ROUTE' });
  });

  it('only opens the Map when the route is already plotted', () => {
    const state = findState('53', (o) => o.kind === 'TRAVEL_TO');
    const first = spyHandlers();
    resolveNextStrip(state, first)?.onPress?.();
    const plotted = first.dispatched.reduce(gameReducer, state);
    const again = spyHandlers();
    resolveNextStrip(plotted, again)?.onPress?.();
    expect(again.dispatched).toEqual([]);
    expect(again.showMap).toHaveBeenCalledTimes(1);
  });

  it('a hub scan target is preselected without entering orbit', () => {
    const state = findState(
      '53',
      (o, s) => o.kind === 'SCAN_BODY' && s.gamePhase === 'STAR_SYSTEM_HUB'
    );
    const handlers = spyHandlers();
    resolveNextStrip(state, handlers)?.onPress?.();
    const objective = nextObjective(state);
    if (objective.kind !== 'SCAN_BODY') throw new Error('expected a scan');
    expect(handlers.selectHubBody).toHaveBeenCalledWith(objective.bodyId);
    expect(handlers.dispatched).toEqual([]);
  });

  it('a scan of the already selected body is done from the dock, not the strip', () => {
    const state = findState(
      '53',
      (o, s) => o.kind === 'SCAN_BODY' && s.gamePhase === 'STAR_SYSTEM_HUB'
    );
    const objective = nextObjective(state);
    if (objective.kind !== 'SCAN_BODY') throw new Error('expected a scan');
    const selected = { ...state, selectedBodyId: objective.bodyId };
    expect(resolveStripTap(selected, objective)).toBeNull();
  });

  it('a deliverable contract opens Missions ▸ Next, where it is handed in, and a system scan shows the Map', () => {
    const state = findState('53', () => true);
    const contract = resolveStripTap(state, { kind: 'COMPLETE_CONTRACT', contractId: 'c1' });
    expect(contract).toEqual({ kind: 'OPEN_PANEL', panel: 'next' });
    expect(resolveStripTap(state, { kind: 'SCAN_SYSTEM' })).toEqual({ kind: 'SHOW_MAP' });
  });

  it('passive steps are not tappable', () => {
    const state = findState('53', () => true);
    const passive: Objective[] = [
      { kind: 'EVADE_PIRATES' },
      { kind: 'ARRIVING', nodeId: 'n', secondsLeft: 3 },
      { kind: 'END_GAME' },
      { kind: 'EXPLORE_FREELY' },
      { kind: 'MINE', bodyId: 'b', newSymbols: [] },
    ];
    passive.forEach((objective) => {
      expect(resolveStripTap(state, objective)).toBeNull();
    });
  });

  it('tapping an open-panel step opens that panel and dispatches nothing', () => {
    const state = findState('53', (o) => o.kind === 'COMPLETE_CONTRACT');
    const handlers = spyHandlers();
    resolveNextStrip(state, handlers)?.onPress?.();
    expect(handlers.openPanel).toHaveBeenCalledTimes(1);
    expect(handlers.openPanel).toHaveBeenCalledWith('next');
    expect(handlers.dispatched).toEqual([]);
  });

  it('tapping a system-scan step shows the Map and dispatches nothing', () => {
    const state = findState('53', (o) => o.kind === 'SCAN_SYSTEM');
    const handlers = spyHandlers();
    resolveNextStrip(state, handlers)?.onPress?.();
    expect(handlers.showMap).toHaveBeenCalledTimes(1);
    expect(handlers.openPanel).not.toHaveBeenCalled();
    expect(handlers.dispatched).toEqual([]);
  });
});

describe('resolveNextStrip while a minigame result is held', () => {
  it('asks the player to claim the result instead of naming the next objective', () => {
    const state = buildCopilotState({
      gamePhase: 'MINIGAME',
      minigames: {
        attempts: {},
        lastAssist: null,
        lastResult: null,
        active: {
          kind: 'ORBITAL_PLANET_SCANR',
          key: 'k',
          attempt: 1,
          context: 'sol-earth',
          subject: 'sol-earth',
          traits: MINIGAME_DEFS.ORBITAL_PLANET_SCANR.traits,
        },
        pendingResult: {
          result: {
            kind: 'ORBITAL_PLANET_SCANR',
            context: 'sol-earth',
            subject: 'sol-earth',
            won: true,
            finalMode: 'WON',
          },
          outcome: { key: 'k', assisted: true },
        },
      },
    });
    const strip = resolveNextStrip(state, spyHandlers());
    expect(strip?.title).toBe('Claim the result');
    expect(strip?.onPress).toBeUndefined();
    expect(strip?.explanation?.length).toBeGreaterThan(0);
    expect(strip?.missionConnection?.length).toBeGreaterThan(0);
    expect(strip?.primaryLabel).toBe('Claim result');
  });
});
