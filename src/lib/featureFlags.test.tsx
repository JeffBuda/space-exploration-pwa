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
  isScreenEnabled,
  getControlReadiness,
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
};

const phaseOverrides: Record<GamePhase, Partial<GameState>> = {
  INSTALL_GATE: {},
  STAR_SYSTEM_HUB: {},
  SPACEPORT_WELCOME: {},
  SPACEPORT_MARKET: {},
  IN_TRANSIT: {
    activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 60, energyCost: 42 },
  },
  ORBITING_BODY: { selectedBodyId: 'earth' },
  LANDING_APPROACH: { selectedBodyId: 'earth' },
  UNSAFE_RECOVERY: { selectedBodyId: 'earth' },
  LANDED_MINING: { selectedBodyId: 'earth', miningElement: 'H' },
  PIRATE_ENCOUNTER: {},
  PIRATE_LOSS: {},
  CODEX_VICTORY: {},
};

const phaseMarkers: Record<GamePhase, string> = {
  INSTALL_GATE: 'Install Required',
  STAR_SYSTEM_HUB: 'Sol',
  SPACEPORT_WELCOME: 'Sol Spaceport',
  SPACEPORT_MARKET: 'Bid',
  IN_TRANSIT: 'Warp progress',
  ORBITING_BODY: 'Earth',
  LANDING_APPROACH: 'Earth',
  UNSAFE_RECOVERY: 'Touchdown', // descentComplete=true shell renders 'Touchdown' (Radix Dialog content doesn't survive SSR)
  LANDED_MINING: 'Element to Mine',
  PIRATE_ENCOUNTER: 'Pirate Interception!',
  PIRATE_LOSS: 'Pirate Loss',
  CODEX_VICTORY: 'CODEX COMPLETE',
};

function renderAppForPhase(phase: GamePhase): string {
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

const appSrc = readFileSync(path.join(cwd, 'src', 'App.tsx'), 'utf8');

describe('FEATURE_REGISTRY manifest', () => {
  it('classifies every GamePhase, with only WELCOME_BRIEFING as wip', () => {
    const expectedKeys = [
      'INSTALL_GATE',
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'IN_TRANSIT',
      'ORBITING_BODY',
      'LANDING_APPROACH',
      'UNSAFE_RECOVERY',
      'LANDED_MINING',
      'PIRATE_ENCOUNTER',
      'PIRATE_LOSS',
      'CODEX_VICTORY',
      'WELCOME_BRIEFING',
    ];
    expect(Object.keys(FEATURE_REGISTRY.screens).sort()).toEqual(expectedKeys.sort());
    const verifiedPhases = Object.keys(FEATURE_REGISTRY.screens).filter(
      (k) =>
        FEATURE_REGISTRY.screens[k as keyof typeof FEATURE_REGISTRY.screens].readiness ===
        'verified'
    );
    expect(verifiedPhases.sort()).toEqual(
      expectedKeys.filter((k) => k !== 'WELCOME_BRIEFING').sort()
    );
    expect(FEATURE_REGISTRY.screens.WELCOME_BRIEFING.readiness).toBe('wip');
  });

  it('marks nav/cargo/codex/game/debug verified and log wip', () => {
    expect(FEATURE_REGISTRY.drawerTabs.nav.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.cargo.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.codex.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.game.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.debug.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.log.readiness).toBe('wip');
    expect(getVisibleDrawerTabs(false)).toEqual(['nav', 'cargo', 'codex', 'game', 'debug']);
    expect(getVisibleDrawerTabs(true)).toEqual(['nav', 'cargo', 'codex', 'log', 'game', 'debug']);
  });

  it('isFeatureEnabled gates wip on the toggle and always passes verified', () => {
    expect(isFeatureEnabled('verified', false)).toBe(true);
    expect(isFeatureEnabled('verified', true)).toBe(true);
    expect(isFeatureEnabled('wip', false)).toBe(false);
    expect(isFeatureEnabled('wip', true)).toBe(true);
  });

  it('domain selectors consult the registry', () => {
    expect(isScreenEnabled('STAR_SYSTEM_HUB', false)).toBe(true);
    expect(isScreenEnabled('WELCOME_BRIEFING', false)).toBe(false);
    expect(isScreenEnabled('WELCOME_BRIEFING', true)).toBe(true);
    expect(isDrawerTabEnabled('log', false)).toBe(false);
    expect(isDrawerTabEnabled('log', true)).toBe(true);
    expect(isDrawerTabEnabled('debug', false)).toBe(true);
    expect(isControlEnabled('debug.show-wip-features', false)).toBe(true);
    expect(isControlEnabled('debug.clear-logs', false)).toBe(false);
    expect(isControlEnabled('debug.clear-logs', true)).toBe(true);
    expect(isControlEnabled('victory.inspect-codex', false)).toBe(false);
    expect(isControlEnabled('market.buy', false)).toBe(true);
    expect(isControlEnabled('does-not-exist', false)).toBe(false);
  });

  it('action-dock control IDs are registered and verified by default', () => {
    // Every state-change button promoted to the action dock must be present in
    // the readiness registry and verified (visible without the WIP toggle).
    const dockControls = [
      'star-system.continue-route',
      'star-system.enter-spaceport',
      'star-system.select-body',
      'spaceport.enter-market',
      'spaceport.continue-route',
      'spaceport.undock',
      'market.leave-market',
      'orbiting.approach-landing',
      'orbiting.back-to-system',
      'landing.abort-descent',
      'landing.leave-to-system',
      'mining.take-off',
      'transit.cancel-hop',
      'pirate-loss.continue-transit',
      'recovery.accept-tow',
      'victory.endless-mode',
      'victory.new-run',
    ];
    for (const controlId of dockControls) {
      expect(isControlEnabled(controlId, false), `${controlId} should be verified`).toBe(true);
      expect(getControlReadiness(controlId)).toBe('verified');
    }
  });
});

describe('App.tsx route coverage for verified screens', () => {
  const verifiedPhases = Object.keys(FEATURE_REGISTRY.screens).filter(
    (k) =>
      FEATURE_REGISTRY.screens[k as keyof typeof FEATURE_REGISTRY.screens].readiness === 'verified'
  ) as GamePhase[];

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

  it('renders the GamePhase screen title in TopHudBar for shell-rendered screens', () => {
    // Only screens routed through renderShell render TopHudBar with a screenTitle.
    // Full-viewport overlays (IN_TRANSIT, PIRATE_ENCOUNTER, PIRATE_LOSS, CODEX_VICTORY)
    // and INSTALL_GATE do not render the shell HUD, so they are excluded here.
    const screenTitles: Record<GamePhase, string> = {
      STAR_SYSTEM_HUB: 'Star System',
      SPACEPORT_WELCOME: 'Spaceport',
      SPACEPORT_MARKET: 'Market',
      ORBITING_BODY: 'Orbiting',
      LANDING_APPROACH: 'Landing',
      LANDED_MINING: 'Mining',
      UNSAFE_RECOVERY: 'Unsafe Recovery',
    };
    for (const [phase, expectedTitle] of Object.entries(screenTitles)) {
      const html = renderAppForPhase(phase as GamePhase);
      expect(html, `${phase} renders screen title '${expectedTitle}' in TopHudBar`).toContain(
        expectedTitle
      );
    }
  });
});

describe('BottomDrawer tabs', () => {
  it('renders only verified tabs in default mode, each with a non-empty panel', () => {
    const verifiedTabMarkers: Record<Exclude<DrawerTabId, 'log'>, string> = {
      nav: 'Open Star Map',
      cargo: 'Cargo Hold',
      codex: 'Discovery Codex', // '118 elements' is SSR-split ('118<!-- -->elements') and not asserted
      game: 'Game Utilities',
      debug: 'Debug Logs',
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
    // The default drawer tab bar contains no Log tab and no WIP badges.
    const tabBar = renderToString(
      <BottomDrawer tabs={getVisibleDrawerTabs(false)} drawerData={{}} />
    );
    expect(tabBar).not.toContain("Captain's Log"); // log tab hidden by default
    expect(tabBar).not.toMatch(/>WIP</); // no WIP badges (toggle label 'Show WIP Features' doesn't match)
  });

  it('renders the wip Log tab with a WIP badge when showWipFeatures is on', () => {
    const tabBar = renderToString(
      <BottomDrawer tabs={getVisibleDrawerTabs(true)} drawerData={{}} />
    );
    expect(tabBar).toMatch(/aria-label="Log"/); // log tab trigger visible in WIP mode
    expect(tabBar).toMatch(/>WIP</); // WIP badge on the Log tab trigger

    const logPanel = renderToString(
      <BottomDrawer
        tabs={getVisibleDrawerTabs(true)}
        activeTab="log"
        drawerState="expanded"
        drawerData={{}}
      />
    );
    expect(logPanel).toContain('Captain'); // 'Captain&#x27;s Log' is SSR-escaped
    expect(logPanel).toContain('Log Empty'); // log panel renders placeholder content
  });
});

describe('DebugTab', () => {
  const onToggle = vi.fn();

  beforeEach(() => {
    onToggle.mockClear();
  });

  it('defaults to off: toggle aria-checked=false, no wip buttons, status note present', () => {
    const html = renderToString(
      <DebugTab showWipFeatures={false} onToggleShowWipFeatures={onToggle} />
    );
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('Show WIP Features');
    expect(html).toContain('Default: Verified features only (in-memory session toggle)');
    expect(html).not.toContain('Clear Logs');
    expect(html).not.toContain('Export Logs');
    expect(html).not.toMatch(/>WIP</); // toggle label mentions WIP; no WIP badges yet
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('reveals wip buttons with WIP badges when the toggle is on', () => {
    const html = renderToString(
      <DebugTab showWipFeatures={true} onToggleShowWipFeatures={onToggle} />
    );
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Clear Logs');
    expect(html).toContain('Export Logs');
    expect((html.match(/>WIP</g) ?? []).length).toBe(2); // one WIP badge per revealed WIP stub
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
