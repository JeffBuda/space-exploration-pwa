/**
 * Architecture contract: every `GamePhase` must be wired end to end.
 *
 * For each phase the app needs
 *   1. a screen handler  — `App` renders a screen for it without throwing,
 *   2. a HUD title       — `resolveHudTitle` returns a phase-specific title,
 *   3. a feature entry   — `FEATURE_REGISTRY.screens` declares its readiness.
 *
 * `PHASES` is a compile-time exhaustive `Record<GamePhase, …>`, so adding a
 * phase to the engine union fails the build here until it is wired everywhere.
 * Layer direction and import cycles are enforced separately by
 * `npm run depcruise` (`.dependency-cruiser.cjs`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { FEATURE_REGISTRY } from '@/lib/featureFlags';
import { resolveHudTitle } from '@/lib/hudTitle';
import { presentationOf } from '@/game/minigamePresentation';
import { deepFreeze } from '@/test/deepFreeze';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const BASE = createInitialGameState('architecture-seed');
const SOL_NEIGHBOR = BASE.universeEdges.find((e) => e.sourceId === 'sol')?.targetId ?? 'sol';
const SAFE_BODY = (BASE.universeBodies.sol ?? []).find((b) => b.safety === 'Safe');
const hop = { fromNodeId: 'sol', toNodeId: SOL_NEIGHBOR, remainingSeconds: 60, energyCost: 5 };
const bodyOverrides = {
  selectedBodyId: SAFE_BODY?.id ?? null,
  scannedBodyIds: SAFE_BODY ? [SAFE_BODY.id] : [],
};

/** A renderable, self-consistent state per phase. Exhaustive over `GamePhase`. */
const PHASES: Record<GamePhase, Partial<GameState>> = {
  INSTALL_GATE: {},
  STAR_SYSTEM_HUB: {},
  SPACEPORT_WELCOME: {},
  SPACEPORT_MARKET: {},
  SPACEPORT_JOB_BOARD: {},
  IN_TRANSIT: { activeHop: hop, activeRoute: [SOL_NEIGHBOR] },
  MINIGAME: {
    activeHop: hop,
    activeRoute: [SOL_NEIGHBOR],
    minigames: {
      attempts: {},
      lastAssist: null,
      active: { kind: 'SIGNAL_JAMMER', key: 'arch::jammer::1', attempt: 1 },
    },
  },
  PIRATE_LOSS: { activeHop: hop, activeRoute: [SOL_NEIGHBOR] },
  ORBITING_BODY: { ...bodyOverrides, scanRemainingSeconds: 30 },
  LANDING_APPROACH: { ...bodyOverrides, descentRemainingSeconds: 20 },
  LANDED_MINING: { ...bodyOverrides, miningElement: 'Fe' },
  CODEX_VICTORY: {},
};
const ALL_PHASES = Object.keys(PHASES) as GamePhase[];

function stateFor(phase: GamePhase): GameState {
  return deepFreeze({ ...BASE, ...PHASES[phase], gamePhase: phase, credits: 100 });
}

function renderApp(state: GameState): string {
  vi.mocked(usePersistentGame).mockReturnValue({
    state,
    dispatch: vi.fn(),
    hydrated: true,
    welcomeBack: null,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  });
  return renderToStaticMarkup(createElement(App));
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

describe('GamePhase wiring', () => {
  it.each(ALL_PHASES)('%s has a FEATURE_REGISTRY screen entry', (phase) => {
    const entry = FEATURE_REGISTRY.screens[phase];
    expect(entry, `FEATURE_REGISTRY.screens.${phase}`).toBeDefined();
    expect(entry.label.trim().length).toBeGreaterThan(0);
    expect(['verified', 'wip']).toContain(entry.readiness);
  });

  it.each(ALL_PHASES)('%s has a phase-specific HUD title', (phase) => {
    const withName = (locationName: string) =>
      resolveHudTitle({ gamePhase: phase, locationName, hopFromName: 'A', hopToName: 'B' });
    const title = withName('Location One');
    expect(title.trim().length).toBeGreaterThan(0);
    // The default branch just echoes the location name: that means "no HUD title".
    expect(title, 'falls through to the location-name default').not.toBe('Location One');
  });

  it.each(ALL_PHASES)('%s renders through a screen handler in App', (phase) => {
    const state = stateFor(phase);
    const markup = renderApp(state);
    expect(markup.length).toBeGreaterThan(0);
    if (phase === 'LANDING_APPROACH') {
      // The landing mini game hides the HUD on phone widths to free vertical space.
      expect(markup).not.toContain('data-testid="top-hud-bar"');
      return;
    }
    const title = resolveHudTitle({
      gamePhase: phase,
      locationName: state.universeNodes[state.currentLocationId]?.name ?? '',
      hopFromName: state.universeNodes.sol?.name,
      hopToName: state.universeNodes[SOL_NEIGHBOR]?.name,
      bodyName: SAFE_BODY?.name,
      minigameTitle: presentationOf(state.minigames.active?.kind ?? '')?.title,
    });
    expect(markup, `${phase} screen shows its HUD title`).toContain(escapeHtml(title));
  });

  it('has no feature-registry screen without a matching engine phase', () => {
    const extras = Object.keys(FEATURE_REGISTRY.screens).filter(
      (id) => !(id in PHASES) && id !== 'MINIGAME'
    );
    expect(extras).toEqual([]);
  });
});
