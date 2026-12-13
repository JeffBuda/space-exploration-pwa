import { noop } from '@/lib/noop';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { HudStats } from '@/lib/hudStats';
import { renderDrawerPanel, resolveTabs } from './drawer/drawerPanels';
import { renderShellPanel } from './drawer/shellPanels';
import { HudMenu } from './HudMenu';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { useDesktopPrefs, type DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { DesktopDeck } from './DesktopDeck';
import { resolveDisplaySystemName } from '@/lib/displaySystemName';
import { DockedConsoleTabs } from './DockedConsoleTabs';
import { ScreenColumn, ScreenStatusBarSlot } from './ScreenParts';
import {
  BottomDrawer,
  type DrawerPanelRenderer,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerState,
} from './BottomDrawer';

export type DrawerTabId = BottomDrawerTab;

export interface ScreenProps extends HelpSlotProps {
  /** Render the status bar (hidden on pre-game gates) */
  showStatusBar?: boolean;
  /** Active screen / game-state title shown in the Top HUD (defaults to the location). */
  hudTitle?: string;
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
  const { isDeck, desktop, children, nextStrip, helpAlert, actionDock } = props;
  const { drawerData, renderPanel } = props;
  if (!isDeck) return <ScreenColumn {...props}>{children}</ScreenColumn>;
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

/** The HUD shows unless it is hidden outright. */
function resolveStatusBarVisible(showStatusBar: boolean | undefined): boolean {
  return showStatusBar ?? true;
}

/** Density scopes the compact desktop CSS; it is only set while the deck is mounted. */
function densityAttr(isDeck: boolean, desktop: DesktopPrefsApi): string | undefined {
  return isDeck ? desktop.prefs.density : undefined;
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
 *
 * App-shell contract (BT-11, enforced by tests/e2e/app-shell.spec.ts): on phone widths
 * the shell is a three-region column filling the dynamic viewport (`h-dvh`,
 * `overflow-hidden` — the document itself never scrolls; it is not swapped for `100vh`
 * because the shell must track the mobile visual viewport). Top chrome
 * (`[data-app-chrome="top"]`, safe-area padded by `--sat`) and the stage
 * (`screen-stage`, the remaining `flex-1 min-h-0 min-w-0` space) stack with no gap or
 * overlap below it; the main region (`screen-main`) is the stage's designated scroller
 * (`data-ux-scroll-region="main/panel"`, `overflow-y-auto`, shrinkable via
 * `min-h-0`/`min-w-0`); bottom chrome (`[data-app-chrome="bottom"]` drawer sheet,
 * `--sab` padded) sits flush with the shell's bottom edge, over a spacer reserving
 * only its collapsed height. Resizing the viewport only resizes the main region.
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
  const showStatusBar = resolveStatusBarVisible(props.showStatusBar);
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
    });
  const menuPanels = resolveTabs(props.tabs, true).filter(isMenuPanel);

  return (
    <main
      data-testid="app-shell"
      data-desktop-density={densityAttr(isDeck, desktop)}
      className={cn(
        'relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-background lg:max-w-2xl xl:max-w-none',
        className
      )}
    >
      <ScreenStatusBarSlot
        keyboardOpen={keyboardOpen}
        showStatusBar={showStatusBar}
        displaySystemName={displaySystemName}
        credits={credits}
        energy={energy}
        hudTitle={hudTitle}
        hudStats={props.hudStats}
        menu={
          isDeck ? undefined : (
            <HudMenu panels={menuPanels} renderPanel={(p, dismiss) => renderPanel(p, dismiss)} />
          )
        }
      />
      <ScreenBody
        isDeck={isDeck}
        keyboardOpen={keyboardOpen}
        desktop={desktop}
        covered={drawerState !== 'collapsed'}
        nextStrip={props.nextStrip}
        helpAlert={props.helpAlert}
        actionDock={props.actionDock}
        drawerData={drawerData}
        renderPanel={renderPanel}
        tabs={props.tabs}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        drawer={
          <BottomDrawer
            keyboardOpen={keyboardOpen}
            drawerState={drawerState}
            onDrawerStateChange={handleDrawerStateChange}
            activeTab={activeTab}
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
