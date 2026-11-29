import { StatusBar } from './StatusBar';
import { PersistentBottomDrawer } from './PersistentBottomDrawer';
import { cn } from '@/lib/utils';
import type { StarNode, RouteEdge, CargoSlot } from '@/engine/mapTypes';

export type DrawerTabId = 'nav' | 'cargo' | 'codex' | 'log' | 'game' | 'debug';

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
  /** Initial drawer snap point (default: collapsed = 0.15) */
  defaultDrawerSnap?: number;
  /** Controlled drawer open state */
  drawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
  /** Active drawer tab */
  activeTab?: DrawerTabId;
  onActiveTabChange?: (tab: DrawerTabId) => void;
  /** Data for drawer tabs */
  drawerData?: {
    /** Nav tab: map nodes/edges for StarMapCanvas */
    nodes?: Record<string, StarNode>;
    edges?: RouteEdge[];
    currentLocationId?: string;
    activeRoute?: string[];
    /** Cargo tab */
    cargoHold?: CargoSlot[];
    /** Codex tab */
    discoveredCount?: number;
    /** Log tab */
    logEntries?: LogEntry[];
  };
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

function resolveActiveSnapPoint(open: boolean | undefined, defaultSnap: number): number {
  const snap = defaultSnap;
  if (!open) return snap;
  if (snap !== 0.15) return snap;
  return 0.4;
}

interface ScreenLayoutProps {
  showStatusBar: boolean;
  systemName: string;
  credits: number;
  energy: number;
  maxEnergy: number;
  regenLabel?: string;
  children: React.ReactNode;
  defaultDrawerSnap: number;
  open: boolean | undefined;
  onOpenChange?: (open: boolean) => void;
  activeTab: DrawerTabId;
  onActiveTabChange?: (tab: DrawerTabId) => void;
  drawerData: ScreenProps['drawerData'];
}

/**
 * Screen — composite layout shell with three vertical tiers:
 * 1. Top StatusBar — read-only metrics (system, credits, energy, regen)
 * 2. Dynamic Middle Viewport — active primary screen content
 * 3. Collapsible & Expandable Bottom Drawer — 6 persistent tabs
 */
export function Screen(props: ScreenProps) {
  const {
    showStatusBar = true,
    systemName = 'Sol',
    credits = 0,
    energy = 100,
    maxEnergy = 100,
    inTransit = false,
    transitTargetName,
    regenLabel,
    children,
    defaultDrawerSnap = 0.15,
    drawerOpen,
    onDrawerOpenChange,
    activeTab = 'nav',
    onActiveTabChange,
    drawerData = {},
  } = props;

  const displaySystemName = resolveDisplaySystemName(inTransit, transitTargetName, systemName);
  const activeSnapPoint = resolveActiveSnapPoint(drawerOpen, defaultDrawerSnap);

  return (
    <ScreenLayout
      showStatusBar={showStatusBar}
      systemName={displaySystemName}
      credits={credits}
      energy={energy}
      maxEnergy={maxEnergy}
      regenLabel={regenLabel}
      children={children}
      defaultDrawerSnap={defaultDrawerSnap}
      open={drawerOpen}
      onOpenChange={onDrawerOpenChange}
      activeTab={activeTab}
      onActiveTabChange={onActiveTabChange}
      drawerData={drawerData}
    />
  );
}

function ScreenLayout(props: ScreenLayoutProps) {
  const {
    showStatusBar,
    systemName,
    credits,
    energy,
    maxEnergy,
    regenLabel,
    children,
    defaultDrawerSnap,
    open,
    onOpenChange,
    activeTab,
    onActiveTabChange,
    drawerData,
  } = props;

  return (
    <div className="relative mx-auto flex h-dvh w-full max-w-[430px] flex-col bg-background pb-[var(--sab)]">
      {showStatusBar && (
        <StatusBar
          systemName={systemName}
          credits={credits}
          energy={energy}
          maxEnergy={maxEnergy}
          regenLabel={regenLabel}
        />
      )}
      {!showStatusBar && <div className="h-[var(--sat)]" aria-hidden="true" />}
      <main className="flex-1 overflow-y-auto overscroll-contain">{children}</main>
      <PersistentBottomDrawer
        defaultSnap={defaultDrawerSnap}
        open={open}
        onOpenChange={onOpenChange}
        activeTab={activeTab}
        onActiveTabChange={onActiveTabChange}
        nodes={drawerData?.nodes}
        edges={drawerData?.edges}
        currentLocationId={drawerData?.currentLocationId}
        activeRoute={drawerData?.activeRoute}
        cargoHold={drawerData?.cargoHold}
        discoveredCount={drawerData?.discoveredCount}
        logEntries={drawerData?.logEntries}
      />
    </div>
  );
}
