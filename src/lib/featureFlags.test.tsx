/**
 * Vitest architecture contract for the Feature Readiness Registry.
 *
 * Runs in the Node vitest environment (no DOM). `App.tsx` is rendered to
 * static markup with `usePersistentGame` mocked, so no IndexedDB or browser
 * APIs are touched — `showWipFeatures` is pure in-memory React state by
 * construction.
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'fs';
import * as path from 'path';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import {
  FEATURE_REGISTRY,
  getVisibleDrawerTabs,
  isControlEnabled,
  isDrawerTabEnabled,
  isFeatureEnabled,
  type DrawerTabId,
} from './featureFlags';
import { BottomDrawer } from '@/components/layout/BottomDrawer';
import { DebugTab } from '@/components/layout/drawer/DebugTab';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const mockUsePersistentGame = vi.mocked(usePersistentGame);
const cwd = process.cwd();

const defaultHookReturn = {
  state: createInitialGameState('test-seed'),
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
};

/** The phases with a screen today; `MINIGAME` has none until a game enters it (C6). */
type ScreenPhase = Exclude<GamePhase, 'MINIGAME'>;

const phaseOverrides: Record<ScreenPhase, Partial<GameState>> = {
  INSTALL_GATE: {},
  STAR_SYSTEM_HUB: {},
  SPACEPORT_WELCOME: {},
  SPACEPORT_MARKET: {},
  SPACEPORT_JOB_BOARD: {},
  IN_TRANSIT: {
    activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 60, energyCost: 42 },
  },
  ORBITING_BODY: { selectedBodyId: 'sol:p0' },
  LANDING_APPROACH: { selectedBodyId: 'sol:p0' },
  MINING_PROBE_LANDER: {
    selectedBodyId: 'sol:p0',
    minigames: {
      attempts: {},
      lastAssist: null,
      active: { kind: 'MINING_PROBE_LANDER', key: 'flags::lander::1', attempt: 1 },
    },
  },
  LANDED_MINING: { selectedBodyId: 'sol:p0', miningElement: 'H' },
  PIRATE_ENCOUNTER: {
    minigames: {
      attempts: {},
      lastAssist: null,
      active: { kind: 'SIGNAL_JAMMER', key: 'flags::jammer::1', attempt: 1 },
    },
  },
  PIRATE_LOSS: {},
  CODEX_VICTORY: {},
};

const phaseMarkers: Record<ScreenPhase, string> = {
  INSTALL_GATE: 'Install Required',
  STAR_SYSTEM_HUB: 'Sol',
  SPACEPORT_WELCOME: 'Sol Spaceport',
  SPACEPORT_MARKET: 'Bid',
  SPACEPORT_JOB_BOARD: 'Available Contracts',
  IN_TRANSIT: 'Warp progress',
  ORBITING_BODY: 'Sol b',
  LANDING_APPROACH: 'Sol b',
  MINING_PROBE_LANDER: 'Start Landing',
  LANDED_MINING: 'Element to Mine',
  PIRATE_ENCOUNTER: 'Pirate Interception!',
  PIRATE_LOSS: 'Pirate Loss',
  CODEX_VICTORY: 'CODEX COMPLETE',
};

function renderAppForPhase(phase: ScreenPhase): string {
  mockUsePersistentGame.mockReturnValue({
    ...defaultHookReturn,
    state: { ...createInitialGameState('test-seed'), gamePhase: phase, ...phaseOverrides[phase] },
  });
  return stripSsrComments(renderToString(<App />));
}

/** ReactDOM SSR inserts `<!-- -->` comments between adjacent text nodes. */
function stripSsrComments(html: string): string {
  return html.replace(/<!--\s*-->/g, '');
}

// The phase router is split across the root shell and its screen renderers.
const appSrc = ['App.tsx', 'app/renderScreens.tsx']
  .map((file) => readFileSync(path.join(cwd, 'src', file), 'utf8'))
  .join('\n');

describe('FEATURE_REGISTRY manifest', () => {
  it('classifies every GamePhase, with only WELCOME_BRIEFING and MINIGAME as wip', () => {
    const expectedKeys = [
      'INSTALL_GATE',
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'SPACEPORT_JOB_BOARD',
      'IN_TRANSIT',
      'ORBITING_BODY',
      'LANDING_APPROACH',
      'MINING_PROBE_LANDER',
      'LANDED_MINING',
      'PIRATE_ENCOUNTER',
      'PIRATE_LOSS',
      'CODEX_VICTORY',
      'MINIGAME',
      'WELCOME_BRIEFING',
    ];
    expect(Object.keys(FEATURE_REGISTRY.screens).sort()).toEqual(expectedKeys.sort());
    const verifiedPhases = Object.keys(FEATURE_REGISTRY.screens).filter(
      (k) =>
        FEATURE_REGISTRY.screens[k as keyof typeof FEATURE_REGISTRY.screens].readiness ===
        'verified'
    );
    expect(verifiedPhases.sort()).toEqual(
      expectedKeys.filter((k) => k !== 'WELCOME_BRIEFING' && k !== 'MINIGAME').sort()
    );
    expect(FEATURE_REGISTRY.screens.WELCOME_BRIEFING.readiness).toBe('wip');
    expect(FEATURE_REGISTRY.screens.MINIGAME.readiness).toBe('wip');
  });

  it('marks every drawer tab verified, including the log tab', () => {
    expect(FEATURE_REGISTRY.drawerTabs.nav.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.cargo.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.chat.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.log.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.game.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.achievements.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.debug.readiness).toBe('verified');
    expect(getVisibleDrawerTabs(false)).toEqual([
      'nav',
      'cargo',
      'chat',
      'log',
      'game',
      'achievements',
      'debug',
    ]);
    expect(getVisibleDrawerTabs(true)).toEqual([
      'nav',
      'cargo',
      'chat',
      'log',
      'game',
      'achievements',
      'debug',
    ]);
  });

  it('log controls are verified and enabled by default (no showWipFeatures gate)', () => {
    expect(isControlEnabled('log.copy-logs', false)).toBe(true);
    expect(isControlEnabled('log.copy-logs', true)).toBe(true);
    // Genuinely WIP controls stay gated.
    expect(isControlEnabled('game.view-guide', false)).toBe(false);
    expect(isControlEnabled('game.view-guide', true)).toBe(true);
  });

  it('isFeatureEnabled gates wip on the toggle and always passes verified', () => {
    expect(isFeatureEnabled('verified', false)).toBe(true);
    expect(isFeatureEnabled('verified', true)).toBe(true);
    expect(isFeatureEnabled('wip', false)).toBe(false);
    expect(isFeatureEnabled('wip', true)).toBe(true);
  });

  it('domain selectors consult the registry', () => {
    expect(isDrawerTabEnabled('log', false)).toBe(true);
    expect(isDrawerTabEnabled('log', true)).toBe(true);
    expect(isDrawerTabEnabled('debug', false)).toBe(true);
    expect(isControlEnabled('debug.show-wip-features', false)).toBe(true);
    expect(isControlEnabled('game.show-help-bar', false)).toBe(true);
    expect(isControlEnabled('log.copy-logs', false)).toBe(true);
    expect(isControlEnabled('log.copy-logs', true)).toBe(true);
    expect(isControlEnabled('victory.inspect-codex', false)).toBe(false);
    expect(isControlEnabled('market.buy', false)).toBe(true);
    expect(isControlEnabled('does-not-exist', false)).toBe(false);
  });
});

describe('App.tsx route coverage for verified screens', () => {
  const verifiedPhases = Object.keys(FEATURE_REGISTRY.screens).filter(
    (k) =>
      FEATURE_REGISTRY.screens[k as keyof typeof FEATURE_REGISTRY.screens].readiness === 'verified'
  ) as ScreenPhase[];

  it('every verified GamePhase maps to an active switch branch in App.tsx', () => {
    for (const phase of verifiedPhases) {
      expect(appSrc, `App.tsx has a switch branch for ${phase}`).toContain(`case '${phase}':`);
    }
  });

  it('renders each verified phase with no stub fallback and no WIP badges in default mode', () => {
    for (const phase of verifiedPhases) {
      const html = renderAppForPhase(phase);
      expect(html, `${phase} renders its screen content`).toContain(phaseMarkers[phase]);
      expect(html, `${phase} renders no WIP badges in default mode`).not.toContain('WIP');
    }
  });

  it('WELCOME_BRIEFING / WelcomeScreen is not routed by App.tsx', () => {
    expect(appSrc).not.toContain("case 'WELCOME_BRIEFING':");
    expect(appSrc).not.toContain('import { WelcomeScreen }');
    expect(appSrc).not.toContain("from '@/components/screens/WelcomeScreen'");
  });
});

describe('BottomDrawer tabs', () => {
  it('renders only verified tabs in default mode, each with a non-empty panel', () => {
    const verifiedTabMarkers: Record<DrawerTabId, string> = {
      nav: 'Anchored Itinerary',
      cargo: 'Cargo Hold',
      chat: 'StarBot online',
      log: 'Log Empty',
      game: 'Game Utilities',
      // The Goals tab also hosts the 118-element grid ('118 elements' is SSR-split, so not asserted).
      achievements: 'Discovery Codex',
      debug: 'Debug',
    };
    for (const [tab, marker] of Object.entries(verifiedTabMarkers)) {
      const html = renderToString(
        <BottomDrawer
          tabs={getVisibleDrawerTabs(false)}
          activeTab={tab as DrawerTabId}
          drawerState="expanded"
          drawerData={{}}
        />
      );
      expect(html, `${tab} panel renders`).toContain(marker);
    }
    // The default drawer tab bar contains the Log tab trigger and no WIP badges.
    const tabBar = renderToString(
      <BottomDrawer tabs={getVisibleDrawerTabs(false)} drawerData={{}} />
    );
    expect(tabBar).toMatch(/aria-label="Comms"/); // StarBot and Log live behind the Comms tab
    expect(tabBar).not.toMatch(/>WIP</); // no WIP badges
  });

  it('renders the verified Log tab by default with no WIP badge', () => {
    const tabBar = renderToString(
      <BottomDrawer tabs={getVisibleDrawerTabs(false)} drawerData={{}} />
    );
    expect(tabBar).toMatch(/aria-label="Comms"/); // StarBot and Log live behind the Comms tab
    expect(tabBar).not.toMatch(/>WIP</); // no WIP badge on the Log tab trigger

    const emptyLogPanel = renderToString(
      <BottomDrawer
        tabs={['log']}
        activeTab="log"
        drawerState="expanded"
        drawerData={{ logEntries: [] }}
      />
    );
    expect(emptyLogPanel).toContain('Log Empty'); // empty state when no entries yet
  });

  it('renders the Log tab with real log entries when provided', () => {
    const entries = [
      {
        timestamp: 1_000,
        phase: 'Star System → Orbit',
        message: 'Selected body earth',
        category: 'exploration' as const,
      },
      {
        timestamp: 2_000,
        phase: 'Orbit → Descent',
        message: 'Approach landing',
        category: 'exploration' as const,
      },
    ];
    const logPanel = renderToString(
      <BottomDrawer
        tabs={['log']}
        activeTab="log"
        drawerState="expanded"
        drawerData={{ logEntries: entries }}
      />
    );
    expect(logPanel).toContain('Selected body earth');
    expect(logPanel).toContain('Approach landing');
    expect(logPanel).not.toContain('Log Empty');
    expect(logPanel).toContain('Copy Logs');
  });
});

describe('DebugTab', () => {
  const onToggle = vi.fn();

  beforeEach(() => {
    onToggle.mockClear();
  });

  it('defaults to off: only WIP toggle shown', () => {
    const html = renderToString(
      <DebugTab showWipFeatures={false} onToggleShowWipFeatures={onToggle} />
    );
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('Show WIP Features');
    expect(html).toContain('Default: Verified features only (in-memory session toggle)');
    expect(html).not.toContain('Copy Logs');
    expect(html).not.toContain('Copy Error');
    expect(html).not.toContain('Clear Logs');
    expect(html).not.toContain('Export Logs');
    expect(html).not.toMatch(/>WIP</);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('toggle on keeps only WIP toggle', () => {
    const html = renderToString(
      <DebugTab showWipFeatures={true} onToggleShowWipFeatures={onToggle} />
    );
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain('Copy Logs');
    expect(html).not.toContain('Copy Error');
    expect(html).not.toContain('Clear Logs');
    expect(html).not.toContain('Export Logs');
    expect(html).not.toMatch(/>WIP</);
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe('persistence boundary', () => {
  it('showWipFeatures surface area never touches IndexedDB or localStorage', () => {
    const files = [
      path.join(cwd, 'src', 'lib', 'featureFlags.ts'),
      path.join(cwd, 'src', 'components', 'layout', 'drawer', 'DebugTab.tsx'),
      path.join(cwd, 'src', 'App.tsx'),
    ];
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      expect(src, `${file} must not call localStorage`).not.toMatch(/\blocalStorage\./);
      expect(src, `${file} must not call sessionStorage`).not.toMatch(/\bsessionStorage\./);
      expect(src, `${file} must not call IndexedDB/persistence APIs`).not.toMatch(
        /indexedDB\.open|openDatabase|persistRun|IDBDatabase/
      );
    }
  });
});
