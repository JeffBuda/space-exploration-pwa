/**
 * Vitest architecture contract for the Feature Readiness Registry.
 *
 * Runs in the Node vitest environment (no DOM). `App.tsx` is rendered to
 * static markup with `usePersistentGame` mocked, so no IndexedDB or browser
 * APIs are touched — `showWipFeatures` is pure in-memory React state by
 * construction.
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { readFileSync } from 'fs';
import { Writable } from 'node:stream';
import * as path from 'path';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import {
  FEATURE_REGISTRY,
  getVisibleDrawerTabs,
  isControlEnabled,
  isDrawerTabEnabled,
  isFeatureEnabled,
  type DrawerTabId,
} from './featureFlags';
import { BottomDrawer } from '@/components/layout/BottomDrawer';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { DebugTab } from '@/components/layout/drawer/DebugTab';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';
import { noop } from '@/lib/noop';
import { buildProbesTabView } from '@/lib/probeFleetView';
import { buildProbesView } from '@/lib/probeView';

function probesTabFixture() {
  const state = createInitialGameState('flag-test');
  const { launch } = buildProbesView(state, noop);
  return buildProbesTabView(state, launch, {
    selectedId: null,
    select: noop,
    focusRequest: null,
    jump: noop,
  });
}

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

const phaseOverrides: Record<GamePhase, Partial<GameState>> = {
  INSTALL_GATE: {},
  STAR_SYSTEM_HUB: {},
  SPACEPORT_WELCOME: {},
  SPACEPORT_MARKET: {},
  SPACEPORT_JOB_BOARD: {},
  SPACEPORT_BANK: {},
  IN_TRANSIT: {
    activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 60, energyCost: 42 },
  },
  ORBITING_BODY: { selectedBodyId: 'sol:p0' },
  LANDED_MINING: { selectedBodyId: 'sol:p0', miningElement: 'H' },
  MINIGAME: {
    minigames: {
      attempts: {},
      lastAssist: null,
      active: { kind: 'SIGNAL_JAMMER', key: 'flags::jammer::1', attempt: 1 },
    },
  },
  PIRATE_LOSS: {},
  END_GAME: {},
};

const phaseMarkers: Record<GamePhase, string> = {
  INSTALL_GATE: 'Fill the periodic table.',
  STAR_SYSTEM_HUB: 'Sol',
  SPACEPORT_WELCOME: 'Sol Spaceport',
  SPACEPORT_MARKET: 'Bid',
  SPACEPORT_JOB_BOARD: 'Available Contracts',
  SPACEPORT_BANK: 'Spaceport Bank',
  IN_TRANSIT: 'Tap to go faster',
  ORBITING_BODY: 'Sol b',
  LANDED_MINING: 'Element to Mine',
  MINIGAME: 'data-testid="fullscreen-stage"',
  PIRATE_LOSS: 'Pirate Loss',
  END_GAME: 'CODEX COMPLETE',
};

async function renderAppForPhase(phase: GamePhase): Promise<string> {
  mockUsePersistentGame.mockReturnValue({
    ...defaultHookReturn,
    state: { ...createInitialGameState('test-seed'), gamePhase: phase, ...phaseOverrides[phase] },
  });
  return stripSsrComments(await renderAsync(<App />));
}

/** ReactDOM SSR inserts `<!-- -->` comments between adjacent text nodes. */
function stripSsrComments(html: string): string {
  return html.replace(/<!--\s*-->/g, '');
}

// The phase router is split across the root shell and its screen renderers.
const appSrc = ['App.tsx', 'app/renderScreens.tsx']
  .map((file) => readFileSync(path.join(cwd, 'src', file), 'utf8'))
  .join('\n');

/** SSR that awaits Suspense boundaries (lazy Game/Developer panels) before resolving. */
async function renderAsync(node: ReactNode): Promise<string> {
  const chunks: Buffer[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
      chunks.push(chunk);
      callback();
    },
  });
  const done = new Promise<void>((resolve, reject) => {
    sink.on('finish', resolve);
    sink.on('error', reject);
  });
  renderToPipeableStream(node).pipe(sink);
  await done;
  return Buffer.concat(chunks).toString();
}

describe('FEATURE_REGISTRY manifest', () => {
  it('classifies every GamePhase as verified', () => {
    const expectedKeys = [
      'INSTALL_GATE',
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'SPACEPORT_JOB_BOARD',
      'SPACEPORT_BANK',
      'IN_TRANSIT',
      'ORBITING_BODY',
      'LANDED_MINING',
      'PIRATE_LOSS',
      'END_GAME',
      'MINIGAME',
    ];
    expect(Object.keys(FEATURE_REGISTRY.screens).sort()).toEqual(expectedKeys.sort());
    const verifiedPhases = Object.keys(FEATURE_REGISTRY.screens).filter(
      (k) =>
        FEATURE_REGISTRY.screens[k as keyof typeof FEATURE_REGISTRY.screens].readiness ===
        'verified'
    );
    expect(verifiedPhases.sort()).toEqual(expectedKeys.sort());
  });

  it('marks every drawer tab verified, including the log and pybot tabs', () => {
    expect(FEATURE_REGISTRY.drawerTabs.cargo.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.chat.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.pybot.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.log.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.financials.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.loans.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.game.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.starbotOptions.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.achievements.readiness).toBe('verified');
    expect(FEATURE_REGISTRY.drawerTabs.debug.readiness).toBe('verified');
    expect(getVisibleDrawerTabs(false)).toEqual([
      'cargo',
      'chat',
      'probes',
      'pybot',
      'log',
      'financials',
      'loans',
      'notes',
      'hackedBots',
      'game',
      'starbotOptions',
      'achievements',
      'debug',
    ]);
    expect(getVisibleDrawerTabs(true)).toEqual([
      'cargo',
      'chat',
      'probes',
      'pybot',
      'log',
      'financials',
      'loans',
      'notes',
      'hackedBots',
      'game',
      'starbotOptions',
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
  ) as GamePhase[];

  it('every verified GamePhase maps to an active switch branch in App.tsx', () => {
    for (const phase of verifiedPhases) {
      expect(appSrc, `App.tsx has a switch branch for ${phase}`).toContain(`case '${phase}':`);
    }
  });

  it('renders each verified phase with no stub fallback and no WIP badges in default mode', async () => {
    for (const phase of verifiedPhases) {
      const html = await renderAppForPhase(phase);
      expect(html, `${phase} renders its screen content`).toContain(phaseMarkers[phase]);
      expect(html, `${phase} renders no WIP badges in default mode`).not.toContain('WIP');
    }
  });
});

describe('BottomDrawer tabs', () => {
  it('renders only verified tabs in default mode, each with a non-empty panel', async () => {
    // The flat list: the phone sub-tabs (next, elements) are covered in shellPanels.
    const verifiedTabMarkers: Omit<Record<DrawerTabId, string>, 'next' | 'elements'> = {
      cargo: 'Cargo Hold',
      chat: 'StarBot online',
      probes: 'No probes launched yet',
      pybot: 'AutoPylot status',
      log: 'Log Empty',
      financials: 'No financial data yet',
      loans: 'No bank loans',
      notes: 'No notes yet',
      hackedBots: 'No Hacked Bots yet',
      game: 'Save data',
      starbotOptions: 'Voice replies',
      // The Goals tab also hosts the 118-element grid ('118 elements' is SSR-split, so not asserted).
      achievements: 'Discovery Codex',
      debug: 'Show WIP Features',
    };
    for (const [tab, marker] of Object.entries(verifiedTabMarkers)) {
      // Pipeable stream (not renderToString) so lazy Game/Developer panels resolve.
      const drawerData =
        tab === 'probes'
          ? { probes: probesTabFixture() }
          : tab === 'loans'
            ? { loans: { loans: [], onPayoffLoan: () => undefined } }
            : tab === 'notes'
              ? {
                  notes: {
                    notes: [],
                    onCreateNote: () => undefined,
                    onUpdateNote: () => undefined,
                    onDeleteNote: () => undefined,
                  },
                }
              : tab === 'hackedBots'
                ? {
                    hackedBots: {
                      bots: [],
                      placeLabel: (nodeId: string) => nodeId,
                      onArmScript: noop,
                      checkScript: () => null,
                      onCopyToNote: noop,
                      onSetSettlement: noop,
                      onPause: noop,
                      onResume: noop,
                    },
                  }
                : tab === 'pybot'
                  ? {
                      pybot: {
                        state: createInitialGameState('flag-test'),
                        onActivate: () => undefined,
                        onDeactivate: () => undefined,
                        onPause: () => undefined,
                        onResume: () => undefined,
                        onResetMemory: () => undefined,
                      },
                    }
                  : {};
      const html = await renderAsync(
        <BottomDrawer
          tabs={getVisibleDrawerTabs(false)}
          activeTab={tab as DrawerTabId}
          drawerState="expanded"
          drawerData={drawerData}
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
        phase: 'Orbit → Minigame',
        message: 'Began landing run',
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
    expect(logPanel).toContain('Began landing run');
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
