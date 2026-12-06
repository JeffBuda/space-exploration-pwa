import { useState } from 'react';
import { cn } from '@/lib/utils';
import { TopHudBar } from '@/components/game/TopHudBar';
import { HelpBar, type HelpBarAlert } from '@/components/elements/HelpBar';
import type { HudStats } from '@/lib/hudStats';
import { renderDrawerPanel } from './drawer/drawerPanels';
import {
  BottomDrawer,
  DRAWER_BAR_HEIGHT_CLASS,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerState,
} from './BottomDrawer';

export type DrawerTabId = BottomDrawerTab;

export interface ScreenProps {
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
  /** Solar regen label override */
  regenLabel?: string;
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
  /** Ordered drawer tabs (default: nav, cargo, codex, log, debug). */
  tabs?: BottomDrawerTab[];
  /** Data (and nav callbacks) for drawer tabs, wired to gameReducer by the shell. */
  drawerData?: BottomDrawerTabData;
  /** Optional extra classes merged onto the root element (e.g. top clearance for a fixed header). */
  className?: string;
  /** State-change action bar rendered between the scrollable middle content and the bottom drawer. */
  actionDock?: React.ReactNode;
  /** Read-only help copy shown immediately above the action dock. Omit to hide the help bar. */
  helpText?: string;
  /** High-priority notice that takes over the help slot until dismissed. */
  helpAlert?: HelpBarAlert;
}

function resolveDisplaySystemName(
  inTransit: boolean,
  transitTargetName: string | undefined,
  systemName: string
): string {
  if (!inTransit) return systemName;
  if (!transitTargetName) return systemName;
  return `${systemName} → ${transitTargetName}`;
}

interface ScreenStatusBarSlotProps {
  showStatusBar: boolean;
  displaySystemName: string;
  credits: number;
  energy: number;
  regenLabel?: string;
  hudTitle?: string;
  hudStats?: HudStats;
}

function ScreenStatusBarSlot({
  showStatusBar,
  displaySystemName,
  credits,
  energy,
  regenLabel,
  hudTitle,
  hudStats,
}: ScreenStatusBarSlotProps) {
  if (!showStatusBar) {
    return null;
  }
  return (
    <TopHudBar
      systemName={hudTitle ?? displaySystemName}
      locationName={hudTitle ? displaySystemName : undefined}
      credits={credits}
      energy={energy}
      regenLabel={regenLabel}
      stats={hudStats}
    />
  );
}

/**
 * React 18's typings have no `inert`. Content the open drawer covers is made inert so
 * it cannot be focused or tapped through the scrim.
 */
function inertWhen(covered: boolean): Record<string, string> {
  return covered ? { inert: '' } : {};
}

interface ScreenMainProps {
  children: React.ReactNode;
  covered: boolean;
}

/**
 * ScreenMain — the scrollable middle viewport. It always fills the space between
 * the HUD and the action dock and never resizes: the drawer overlays it.
 */
function ScreenMain({ children, covered }: ScreenMainProps) {
  return (
    <main
      data-testid="screen-main"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      {...inertWhen(covered)}
    >
      {children}
    </main>
  );
}

interface ScreenColumnProps {
  children: React.ReactNode;
  covered: boolean;
  helpText?: string;
  helpAlert?: HelpBarAlert;
  actionDock?: React.ReactNode;
  /** The overlay drawer (collapsed tab bar + sheet). */
  drawer: React.ReactNode;
}

/**
 * ScreenColumn — the single-column stage below the HUD: scrollable content, help bar,
 * action dock, and the drawer's reserved tab-bar height. This is the mobile layout.
 */
function ScreenColumn({
  children,
  covered,
  helpText,
  helpAlert,
  actionDock,
  drawer,
}: ScreenColumnProps) {
  return (
    <div data-testid="screen-stage" className="relative flex min-h-0 flex-1 flex-col">
      <ScreenMain covered={covered}>{children}</ScreenMain>
      <HelpBar text={helpText} alert={helpAlert} />
      {actionDock ? (
        <div
          data-testid="screen-action-dock"
          className="flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1 [&_button]:min-h-[48px]"
          {...inertWhen(covered)}
        >
          {actionDock}
        </div>
      ) : null}
      {/* Reserves the collapsed tab bar so the overlay drawer never covers the dock at rest. */}
      <div
        aria-hidden="true"
        data-testid="drawer-dock-spacer"
        className={cn('shrink-0', DRAWER_BAR_HEIGHT_CLASS)}
      />
      {drawer}
    </div>
  );
}

/**
 * Screen — the single composite layout shell used by every screen and story:
 * 1. Top HUD (TopHudBar) — screen title, location, credits, energy, regen
 * 2. Dynamic middle viewport — screen-specific content (children)
 * 3. Help bar (optional) + action dock — read-only help text directly above the CTA
 *    button stack, which sits just above the collapsed tab bar
 * 4. Bottom drawer — Nav / Cargo / Codex / Log / Game / Debug tabs, an overlay that
 *    slides over (never reflows) the screen; the stage reserves only its tab-bar height
 */
export function Screen(props: ScreenProps) {
  const {
    hudTitle,
    systemName = 'Sol',
    credits = 0,
    energy = 100,
    showStatusBar,
    inTransit,
    transitTargetName,
    regenLabel,
    hudStats,
    children,
    defaultDrawerState,
    drawerState: drawerStateProp,
    onDrawerStateChange,
    activeTab,
    onActiveTabChange,
    tabs,
    drawerData,
    className,
    actionDock,
    helpText,
    helpAlert,
  } = props;

  const [internalDrawerState, setInternalDrawerState] = useState<DrawerState>(
    defaultDrawerState ?? 'collapsed'
  );
  const drawerState = drawerStateProp ?? internalDrawerState;
  const displaySystemName = resolveDisplaySystemName(
    inTransit ?? false,
    transitTargetName,
    systemName
  );

  const handleDrawerStateChange = (next: DrawerState) => {
    setInternalDrawerState(next);
    onDrawerStateChange?.(next);
  };

  const covered = drawerState !== 'collapsed';

  return (
    <div
      className={cn(
        'relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-background',
        className
      )}
    >
      <ScreenStatusBarSlot
        showStatusBar={showStatusBar ?? true}
        displaySystemName={displaySystemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
        hudTitle={hudTitle}
        hudStats={hudStats}
      />
      <ScreenColumn
        covered={covered}
        helpText={helpText}
        helpAlert={helpAlert}
        actionDock={actionDock}
        drawer={
          <BottomDrawer
            drawerState={drawerState}
            onDrawerStateChange={handleDrawerStateChange}
            activeTab={activeTab}
            onTabChange={onActiveTabChange}
            tabs={tabs}
            defaultTab="nav"
            defaultState={defaultDrawerState}
            drawerData={drawerData}
            renderPanel={(tab, collapse) => renderDrawerPanel(tab, drawerData ?? {}, collapse)}
          />
        }
      >
        {children}
      </ScreenColumn>
    </div>
  );
}
