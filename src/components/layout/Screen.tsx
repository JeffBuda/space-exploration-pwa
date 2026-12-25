import { cn } from '@/lib/utils';
import { type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { NextStepProps } from '@/components/layout/NextStepPill';
import { DockSettleScope } from '@/components/layout/DockSettleScope';
import type { HudStats } from '@/lib/hudStats';
import type { AutoPylotHudModel } from '@/lib/autopylotHud';
import { AutoPylotHudRow } from '@/components/game/AutoPylotHudRow';
import { renderDrawerPanel } from './drawer/drawerPanels';
import { resolveTabs } from '@/lib/shellTabs';
import { renderShellPanel } from './drawer/shellPanels';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { useDesktopPrefs, type DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { resolveDisplaySystemName } from '@/lib/displaySystemName';
import { DeckBody } from './DeckBody';
import { resolveDrawerChrome } from './drawerChrome';
import { useScreenDrawerState } from './useScreenDrawerState';
import { PhoneDrawer, ScreenColumn, StatusSlot } from './ScreenParts';
import { SCREEN_HELP_CONTENT, type ScreenHelpContent } from '@/lib/screenHelpContent';
import type { ScreenTutorial } from './ScreenHelp';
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
 * - `'none'` — chromeless fullscreen (every minigame stage): no HUD or help row, no help bar, no
 *   action dock, no drawer and no desktop deck, and no width cap; the child alone fills the
 *   viewport.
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
  /** The next step behind the HUD `Next?` pill. Omit to hide the pill (install gate, or switched off in the Game menu). */
  nextStrip?: NextStepProps;
  /** Tutorial mode: opens the screen's help on arrival until the player marks it understood. */
  tutorial?: ScreenTutorial;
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
  /** The AutoPylot HUD row; absent while no script is running (the row is not rendered). */
  autopylot?: AutoPylotHudModel;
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
  /**
   * Drops the bottom tab drawer (phone tab bar and, at deck widths, the desktop deck):
   * HUD, help strip and action dock stay. Used by the end-game screen, whose card is the
   * whole point and must screenshot clean.
   */
  hideDrawer?: boolean;
}

/** Viewports at or above this width show the two-column desktop command deck (Tailwind `xl`). */
const DESKTOP_DECK_QUERY = '(min-width: 1280px)';

interface ScreenBodyProps extends HelpSlotProps {
  isDeck: boolean;
  /** Chromeless fullscreen: the mobile column without any chrome, even at deck widths. */
  chromeless?: boolean;
  /** No bottom drawer/deck: the mobile column (minus the drawer) at every width. */
  hideDrawer?: boolean;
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
  /** Rail sheet open/closed on the deck; any state but `collapsed` is open. */
  drawerState: DrawerState;
  onDrawerStateChange: (state: DrawerState) => void;
  drawer: React.ReactNode;
}

/** Chooses the layout: the mobile column (drawer holds the map) or the desktop deck. */
function ScreenBody(props: ScreenBodyProps) {
  const { isDeck, chromeless, children } = props;
  if (!isDeck || chromeless || props.hideDrawer)
    return <ScreenColumn {...props}>{children}</ScreenColumn>;
  return <DeckBody {...props}>{children}</DeckBody>;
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

/** Chromeless fullscreen spans the viewport at any width; the chrome shell caps its column. */
function shellWidthClass(chromeless: boolean): string {
  return chromeless ? 'max-w-none' : 'max-w-[430px] lg:max-w-2xl xl:max-w-none';
}

/** Density scopes the compact desktop CSS; it is only set while the deck is mounted. */
function densityAttr(isDeck: boolean, desktop: DesktopPrefsApi): string | undefined {
  return isDeck ? desktop.prefs.density : undefined;
}

/**
 * Screen — the single composite layout shell used by every screen and story:
 * 1. Top HUD (TopHudBar) — screen title, location, credits, energy, regen; then the AutoPylot row
 *    while a run is active (on every chrome mode, minigame stages included)
 * 2. Dynamic middle viewport — screen-specific content (children)
 * 3. Help bar (optional) + action dock — read-only help text directly above the CTA
 *    button stack, which sits just above the collapsed tab bar
 * 4. Bottom drawer — Nav / Cargo / StarBot / Log / Game / Goals / Debug tabs, an overlay that
 *    slides over (never reflows) the screen; the stage reserves only its tab-bar height
 * 5. At ≥1280px the phone drawer is replaced by the desktop deck: the same stage (screen,
 *    help bar, action dock) with a bottom tab rail whose panels open as a sheet over it, and
 *    a far-right side pane that keeps the Log over StarBot always visible.
 * 6. `chrome='none'` (chromeless fullscreen play) drops 1, 3, 4 and 5 entirely — no HUD
 *    or help row, no help bar, no action dock, no drawer, no deck. The child fills the
 *    shell (`h-(--shell-height)`) at every width, and nothing mounts the chrome hidden behind it.
 */
export function Screen(props: ScreenProps) {
  const { hudTitle, systemName = 'Sol', credits = 0, energy = 100, className } = props;
  const drawerData = props.drawerData ?? {};
  const { drawerState, activeTab, handleDrawerStateChange, handleTabChange } =
    useScreenDrawerState(props);
  const isDeck = useMediaQuery(DESKTOP_DECK_QUERY);
  const desktop = useDesktopPrefs();
  // Phone only: while typing, the HUD (and below, the drawer chrome) gives its
  // height to the text. The desktop deck has no soft keyboard to reclaim space from.
  const keyboardOpen = useKeyboardOpen() && !isDeck;
  const chrome = resolveChrome(props.chrome, props.showStatusBar);
  const chromeless = chrome === 'none';
  const hideDrawer = props.hideDrawer ?? false;
  const displaySystemName = resolveDisplaySystemName(
    props.inTransit,
    props.transitTargetName,
    systemName
  );

  const resolvedTabs = resolveTabs(props.tabs, true);
  const menuPanels = resolvedTabs.filter(isMenuPanel);
  const renderPanel: DrawerPanelRenderer = (tab, collapse) =>
    renderDrawerPanel(tab, drawerData, collapse);
  const renderPhonePanel: DrawerPanelRenderer = (tab, collapse) =>
    renderShellPanel(tab, drawerData, {
      onPanelChange: handleTabChange,
      onCollapse: collapse,
      keyboardOpen,
      showDeveloper: menuPanels.includes('debug'),
    });
  const { deckShown, covered, tabHelp } = resolveDrawerChrome({
    isDeck,
    chromeless,
    hideDrawer,
    drawerState,
    activeTab,
  });

  return (
    <main
      data-testid="app-shell"
      data-screen-chrome={chrome}
      data-desktop-density={densityAttr(deckShown, desktop)}
      className={cn(
        'relative mx-auto flex h-(--shell-height) w-full flex-col overflow-hidden bg-background',
        shellWidthClass(chromeless),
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
        inTransit={props.inTransit}
        screenHelp={props.screenHelp ?? SCREEN_HELP_CONTENT.fallback}
        tutorial={props.tutorial}
        tabHelp={tabHelp}
        nextStrip={props.nextStrip}
      />
      {/* The row stays on every chrome mode, so AutoPylot can be stopped from any screen. */}
      <AutoPylotHudRow model={keyboardOpen ? undefined : props.autopylot} />
      <ScreenBody
        isDeck={deckShown}
        chromeless={chromeless}
        keyboardOpen={keyboardOpen}
        desktop={desktop}
        hideDrawer={hideDrawer}
        covered={covered}
        helpAlert={props.helpAlert}
        actionDock={
          props.actionDock ? <DockSettleScope>{props.actionDock}</DockSettleScope> : undefined
        }
        drawerData={drawerData}
        renderPanel={renderPanel}
        tabs={props.tabs}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        drawerState={drawerState}
        onDrawerStateChange={handleDrawerStateChange}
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
