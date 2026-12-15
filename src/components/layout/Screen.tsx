import { noop } from '@/lib/noop';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { HudStats } from '@/lib/hudStats';
import { renderDrawerPanel } from './drawer/drawerPanels';
import { resolveTabs, shellTabFor } from '@/lib/shellTabs';
import { renderShellPanel } from './drawer/shellPanels';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { useDesktopPrefs, type DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { DesktopDeck } from './DesktopDeck';
import { resolveDisplaySystemName } from '@/lib/displaySystemName';
import { DockedConsoleTabs } from './DockedConsoleTabs';
import { PhoneDrawer, ScreenColumn, StatusSlot } from './ScreenParts';
import { resolveTabHelp, type ScreenHelpContent } from '@/lib/screenHelpContent';
import {
  type DrawerPanelRenderer,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerState,
} from './BottomDrawer';

export type DrawerTabId = BottomDrawerTab;

/**
 * How much shell chrome surrounds the active screen:
 * - `'full'` — Top HUD, help bar, action dock, drawer (phone) or deck (≥1280px).
 * - `'hud-hidden'` — no Top HUD, but the slim `Help` pill row, help bar and drawer/deck stay
 *   (pre-game gates, where guidance and the Game tab must remain reachable).
 * - `'none'` — chromeless fullscreen play: no HUD or help row, no help bar, no action
 *   dock, no drawer and no desktop deck; the child alone fills the viewport.
 */
export type ScreenChrome = 'full' | 'hud-hidden' | 'none';

export interface ScreenProps extends HelpSlotProps {
  /** Shell chrome around the child (default `'full'`). See `ScreenChrome`. */
  chrome?: ScreenChrome;
  /**
   * Legacy alias, deprecated in favour of `chrome`: `false` maps to `'hud-hidden'`,
   * `true` to `'full'`. When both are given, `chrome` wins — one resolved variant.
   */
  showStatusBar?: boolean;
  /** Active screen / game-state title shown in the Top HUD (defaults to the location). */
  hudTitle?: string;
  /** Registry guidance for the HUD `Help` pill; falls back to generic guidance when omitted. */
  screenHelp?: ScreenHelpContent;
  /** Current location / system name for the Top HUD */
  systemName?: string;
  /** Integer credits */
  credits?: number;
  /** Current energy */
  energy?: number;
  /** In transit format: "Sol → Proxima" */
  inTransit?: boolean;
  /** Transit target name when inTransit */
  transitTargetName?: string;
  /** HUD counters: contracts, cargo variety, route leg, current body. */
  hudStats?: HudStats;
  /** Middle viewport content */
  children: React.ReactNode;
  /** Initial drawer state (default: collapsed) */
  defaultDrawerState?: DrawerState;
  /** Controlled drawer state */
  drawerState?: DrawerState;
  onDrawerStateChange?: (state: DrawerState) => void;
  /** Active drawer tab */
  activeTab?: DrawerTabId;
  onActiveTabChange?: (tab: DrawerTabId) => void;
  /** Ordered drawer tabs (default: nav, cargo, chat, log, debug). */
  tabs?: BottomDrawerTab[];
  /** Data (and nav callbacks) for drawer tabs, wired to gameReducer by the shell. */
  drawerData?: BottomDrawerTabData;
  /** Optional extra classes merged onto the root element (e.g. top clearance for a fixed header). */
  className?: string;
  /** State-change action bar rendered between the scrollable middle content and the bottom drawer. */
  actionDock?: React.ReactNode;
}

/** Viewports at or above this width show the two-column desktop command deck (Tailwind `xl`). */
const DESKTOP_DECK_QUERY = '(min-width: 1280px)';

interface ScreenBodyProps extends HelpSlotProps {
  isDeck: boolean;
  /** Chromeless fullscreen: the mobile column without any chrome, even at deck widths. */
  chromeless?: boolean;
  /** Soft keyboard up (phone layout): chrome stays hidden so text gets the height. */
  keyboardOpen: boolean;
  desktop: DesktopPrefsApi;
  covered: boolean;
  children: React.ReactNode;
  actionDock?: React.ReactNode;
  drawerData: BottomDrawerTabData;
  renderPanel: DrawerPanelRenderer;
  tabs?: BottomDrawerTab[];
  activeTab: DrawerTabId;
  onTabChange: (tab: DrawerTabId) => void;
  drawer: React.ReactNode;
}

/** Chooses the layout: the mobile column (drawer holds the map) or the desktop deck (map pane). */
function ScreenBody(props: ScreenBodyProps) {
  const { isDeck, chromeless, desktop, children, nextStrip, helpAlert, actionDock } = props;
  const { drawerData, renderPanel } = props;
  if (!isDeck || chromeless) return <ScreenColumn {...props}>{children}</ScreenColumn>;
  return (
    <DesktopDeck
      desktop={desktop}
      mapPane={renderPanel('nav', noop)}
      nextStrip={nextStrip}
      helpAlert={helpAlert}
      actionDock={actionDock}
      console={
        <DockedConsoleTabs
          tabs={resolveTabs(props.tabs, true).filter((tab) => tab !== 'nav')}
          activeTab={props.activeTab}
          onTabChange={props.onTabChange}
          renderPanel={renderPanel}
          unreadLogAlerts={drawerData.unreadLogAlerts}
          heightPx={desktop.prefs.drawerHeightPx}
          onHeightChange={desktop.setDrawerHeight}
          onHeightReset={desktop.resetDrawerHeight}
        />
      }
    >
      {children}
    </DesktopDeck>
  );
}

function isMenuPanel(tab: DrawerTabId): tab is 'game' | 'debug' {
  return tab === 'game' || tab === 'debug';
}

/**
 * The single chrome resolution: an explicit `chrome` wins; the deprecated
 * `showStatusBar` only fills in when `chrome` is absent (`false` → `'hud-hidden'`).
 */
function resolveChrome(
  chrome: ScreenChrome | undefined,
  showStatusBar: boolean | undefined
): ScreenChrome {
  if (chrome) return chrome;
  return showStatusBar === false ? 'hud-hidden' : 'full';
}

/**
 * Help for the expanded phone-drawer tab, or `undefined` when the drawer is
 * collapsed. The desktop deck is always-on chrome rather than an expanded
 * drawer, so it never overrides the screen guidance.
 */
function drawerTabHelp(
  deckShown: boolean,
  drawerState: DrawerState,
  activeTab: DrawerTabId
): ScreenHelpContent | undefined {
  if (deckShown || drawerState === 'collapsed') return undefined;
  return resolveTabHelp(shellTabFor(activeTab));
}

/** Density scopes the compact desktop CSS; it is only set while the deck is mounted. */
function densityAttr(isDeck: boolean, desktop: DesktopPrefsApi): string | undefined {
  return isDeck ? desktop.prefs.density : undefined;
}

/** The stage is covered only by an open drawer — chromeless has none, so never covered. */
function isCovered(chromeless: boolean, drawerState: DrawerState): boolean {
  return !chromeless && drawerState !== 'collapsed';
}

/**
 * Screen — the single composite layout shell used by every screen and story:
 * 1. Top HUD (TopHudBar) — screen title, location, credits, energy, regen
 * 2. Dynamic middle viewport — screen-specific content (children)
 * 3. Help bar (optional) + action dock — read-only help text directly above the CTA
 *    button stack, which sits just above the collapsed tab bar
 * 4. Bottom drawer — Nav / Cargo / StarBot / Log / Game / Goals / Debug tabs, an overlay that
 *    slides over (never reflows) the screen; the stage reserves only its tab-bar height
 * 5. At ≥1280px the drawer is replaced by a persistent map pane + docked console. The
 *    same `renderPanel` feeds both, so the star map is only ever mounted once.
 * 6. `chrome='none'` (chromeless fullscreen play) drops 1, 3, 4 and 5 entirely — no HUD
 *    or help row, no help bar, no action dock, no drawer, no deck. The child fills the
 *    shell (`h-(--shell-height)`) at every width, and nothing mounts the chrome hidden behind it.
 */
export function Screen(props: ScreenProps) {
  const { hudTitle, systemName = 'Sol', credits = 0, energy = 100, className } = props;
  const drawerData = props.drawerData ?? {};
  const [internalDrawerState, setInternalDrawerState] = useState<DrawerState>(
    props.defaultDrawerState ?? 'collapsed'
  );
  const [internalTab, setInternalTab] = useState<DrawerTabId>('nav');
  const isDeck = useMediaQuery(DESKTOP_DECK_QUERY);
  const desktop = useDesktopPrefs();
  // Phone only: while typing, the HUD (and below, the drawer chrome) gives its
  // height to the text. The desktop deck has no soft keyboard to reclaim space from.
  const keyboardOpen = useKeyboardOpen() && !isDeck;
  const chrome = resolveChrome(props.chrome, props.showStatusBar);
  const chromeless = chrome === 'none';
  // No deck is mounted chromeless, so the desktop density scope must not apply either.
  const deckShown = isDeck && !chromeless;
  const drawerState = props.drawerState ?? internalDrawerState;
  const activeTab = props.activeTab ?? internalTab;
  const displaySystemName = resolveDisplaySystemName(
    props.inTransit,
    props.transitTargetName,
    systemName
  );

  const handleDrawerStateChange = (next: DrawerState) => {
    setInternalDrawerState(next);
    props.onDrawerStateChange?.(next);
  };
  const handleTabChange = (next: DrawerTabId) => {
    setInternalTab(next);
    props.onActiveTabChange?.(next);
  };
  const renderPanel: DrawerPanelRenderer = (tab, collapse) =>
    renderDrawerPanel(tab, drawerData, collapse);
  const renderPhonePanel: DrawerPanelRenderer = (tab, collapse) =>
    renderShellPanel(tab, drawerData, {
      onPanelChange: handleTabChange,
      onCollapse: collapse,
      keyboardOpen,
      showDeveloper: menuPanels.includes('debug'),
    });
  const menuPanels = resolveTabs(props.tabs, true).filter(isMenuPanel);
  const tabHelp = drawerTabHelp(deckShown, drawerState, activeTab);

  return (
    <main
      data-testid="app-shell"
      data-screen-chrome={chrome}
      data-desktop-density={densityAttr(deckShown, desktop)}
      className={cn(
        'relative mx-auto flex h-(--shell-height) w-full max-w-[430px] flex-col overflow-hidden bg-background lg:max-w-2xl xl:max-w-none',
        className
      )}
    >
      <StatusSlot
        chromeless={chromeless}
        keyboardOpen={keyboardOpen}
        chrome={chrome}
        displaySystemName={displaySystemName}
        credits={credits}
        energy={energy}
        hudTitle={hudTitle}
        hudStats={props.hudStats}
        screenHelp={props.screenHelp}
        tabHelp={tabHelp}
      />
      <ScreenBody
        isDeck={deckShown}
        chromeless={chromeless}
        keyboardOpen={keyboardOpen}
        desktop={desktop}
        covered={isCovered(chromeless, drawerState)}
        nextStrip={props.nextStrip}
        helpAlert={props.helpAlert}
        actionDock={props.actionDock}
        drawerData={drawerData}
        renderPanel={renderPanel}
        tabs={props.tabs}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        drawer={
          <PhoneDrawer
            chromeless={chromeless}
            isDeck={isDeck}
            keyboardOpen={keyboardOpen}
            drawerState={drawerState}
            activeTab={activeTab}
            onDrawerStateChange={handleDrawerStateChange}
            onTabChange={handleTabChange}
            tabs={props.tabs}
            defaultState={props.defaultDrawerState}
            drawerData={drawerData}
            renderPanel={renderPhonePanel}
          />
        }
      >
        {props.children}
      </ScreenBody>
    </main>
  );
}
