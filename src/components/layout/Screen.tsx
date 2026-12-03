import { useState } from 'react';
import { cn } from '@/lib/utils';
import { StatusBar } from './StatusBar';
import {
  BottomDrawer,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerState,
} from './BottomDrawer';

export type DrawerTabId = BottomDrawerTab;

export interface ScreenProps {
  /** Render the status bar (hidden on pre-game gates) */
  showStatusBar?: boolean;
  /** System name for status bar */
  systemName?: string;
  /** Integer credits */
  credits?: number;
  /** Current energy */
  energy?: number;
  /** Max energy */
  maxEnergy?: number;
  /** In transit format: "Sol → Proxima" */
  inTransit?: boolean;
  /** Transit target name when inTransit */
  transitTargetName?: string;
  /** Solar regen label override */
  regenLabel?: string;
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
}

export interface LogEntry {
  timestamp: number;
  phase: string;
  message: string;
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

// Pass drawer content (and nav callbacks) straight through to the drawer.
function resolveDrawerData(drawerData: BottomDrawerTabData | undefined): BottomDrawerTabData {
  return drawerData ?? {};
}

interface ScreenStatusBarSlotProps {
  showStatusBar: boolean;
  displaySystemName: string;
  credits: number;
  energy: number;
  maxEnergy: number;
  regenLabel?: string;
}

function ScreenStatusBarSlot({
  showStatusBar,
  displaySystemName,
  credits,
  energy,
  maxEnergy,
  regenLabel,
}: ScreenStatusBarSlotProps) {
  if (!showStatusBar) {
    return null;
  }
  return (
    <StatusBar
      systemName={displaySystemName}
      credits={credits}
      energy={energy}
      maxEnergy={maxEnergy}
      regenLabel={regenLabel}
    />
  );
}

interface ScreenMainProps {
  children: React.ReactNode;
  drawerState: DrawerState;
}

/**
 * ScreenMain — middle viewport. Hidden entirely when the drawer is fullscreen
 * so drawer panels (e.g. the Nav star map and route list) run full width below
 * the status bar; shrunk to ~35% when the drawer is expanded.
 */
function ScreenMain({ children, drawerState }: ScreenMainProps) {
  if (drawerState === 'fullscreen') {
    return null;
  }
  return (
    <main
      className={
        drawerState === 'collapsed'
          ? 'flex-1 overflow-y-auto overscroll-contain'
          : 'h-[35%] overflow-y-auto overscroll-contain'
      }
    >
      {children}
    </main>
  );
}

/**
 * Screen — composite layout shell with three vertical tiers:
 * 1. Top StatusBar — read-only metrics (system, credits, energy, regen)
 * 2. Dynamic Middle Viewport — active primary screen content
 * 3. Collapsible & Expandable Bottom Drawer — 5 persistent tabs (Nav, Cargo, Codex, Log, Debug)
 */
export function Screen(props: ScreenProps) {
  const {
    systemName = 'Sol',
    credits = 0,
    energy = 100,
    maxEnergy = 100,
    showStatusBar,
    inTransit,
    transitTargetName,
    regenLabel,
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

  return (
    <div
      className={cn(
        'relative mx-auto flex h-dvh w-full max-w-[430px] flex-col bg-background pb-[var(--sab)]',
        className
      )}
    >
      <ScreenStatusBarSlot
        showStatusBar={showStatusBar ?? true}
        displaySystemName={displaySystemName}
        credits={credits}
        energy={energy}
        maxEnergy={maxEnergy}
        regenLabel={regenLabel}
      />
      <ScreenMain children={children} drawerState={drawerState} />
      {actionDock ? (
        <div
          data-testid="screen-action-dock"
          className="flex flex-col gap-1 border-t border-border bg-card/95 p-2 pb-1 pt-1"
        >
          {actionDock}
        </div>
      ) : null}
      <BottomDrawer
        drawerState={drawerState}
        onDrawerStateChange={handleDrawerStateChange}
        activeTab={activeTab}
        onTabChange={onActiveTabChange}
        tabs={tabs}
        defaultTab="nav"
        defaultState={defaultDrawerState}
        drawerData={resolveDrawerData(drawerData)}
      />
    </div>
  );
}
