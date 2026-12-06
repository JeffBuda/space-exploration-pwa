import { useCallback, useState } from 'react';
import { Bug, BookOpen, FileText, Map, Package, Save, Trophy, X } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import { FEATURE_REGISTRY, type DrawerTabId } from '@/lib/featureFlags';
import { NavTab } from './drawer/NavTab';
import { CargoTab } from './drawer/CargoTab';
import { CodexTab } from './drawer/CodexTab';
import { GameTab, type GameTabProps } from './drawer/GameTab';
import { LogTab } from './drawer/LogTab';
import { DebugTab } from './drawer/DebugTab';
import { AchievementsTab, type AchievementsViewModel } from './drawer/AchievementsTab';
import type { StarNode, RouteEdge, CargoSlot, RouteSummary } from '@/engine/mapTypes';
import { type LogEntry, type RuntimeError } from '@/lib/logStorage';

export type BottomDrawerTab = DrawerTabId;
export type { DrawerTabId } from '@/lib/featureFlags';

export type DrawerState = 'collapsed' | 'expanded' | 'fullscreen';

export interface BottomDrawerTabData {
  /** Nav tab: map nodes/edges for RouteTab */
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  activeRoute?: string[];
  currentEnergy?: number;
  maxEnergy?: number;
  /** Computed anchored route summary (energy cost, affordability, legs). */
  summary?: RouteSummary;
  /** Transient route error from the last map tap (displayed in the Nav tab). */
  routeError?: string | null;
  /** Cargo tab */
  cargoHold?: CargoSlot[];
  /** Codex tab: atomic numbers discovered so far (live from gameReducer). */
  discoveredElementIds?: readonly number[];
  /** Log tab */
  logEntries?: { timestamp: number; phase: string; message: string }[];
  /** Game tab: Export / Import Save, New Run, guides. */
  game?: GameTabProps;
  /** Debug tab: synchronous log snapshot + Copy Logs / Copy Error api. */
  debug?: {
    getLogSnapshotSync: () => {
      entries: readonly LogEntry[];
      errors: readonly RuntimeError[];
      initialSnapshot: unknown;
    };
    copyLogs: () => void;
    copyError: () => void;
  };
  /** Debug tab: in-memory 'Show WIP Features' toggle state. Never persisted. */
  showWipFeatures?: boolean;
  /** Debug tab: handler for toggling 'Show WIP Features'. */
  onToggleShowWipFeatures?: () => void;
  /** Nav tab callbacks, wired to gameReducer by the shell. */
  onEditModeNodeTap?: (nodeId: string) => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  onChartFrontierEdge?: (frontierNodeId: string) => void;
  onSaveRouteSlot?: (slotId: string) => void;
  onLoadRouteSlot?: (slotId: string) => void;
  /** Achievements tab: pre-computed view model from selectAchievementsViewModel. */
  achievementsViewModel?: AchievementsViewModel;
}

interface BottomDrawerProps {
  /** Ordered tabs to render. 'debug' is always rendered last when present. */
  tabs?: BottomDrawerTab[];
  /** Whether the Debug tab is available. @default true */
  debugEnabled?: boolean;
  /** Drawer content data, keyed by tab. */
  drawerData?: BottomDrawerTabData;
  /** Controlled active tab. */
  activeTab?: BottomDrawerTab;
  onTabChange?: (tab: BottomDrawerTab) => void;
  /** Default active tab when uncontrolled. @default 'nav' */
  defaultTab?: BottomDrawerTab;
  /** Controlled drawer state. */
  drawerState?: DrawerState;
  onDrawerStateChange?: (state: DrawerState) => void;
  /** Default drawer state when uncontrolled. @default 'collapsed' */
  defaultState?: DrawerState;
  className?: string;
}

const SWIPE_THRESHOLD_PX = 40;
const DEFAULT_TABS: BottomDrawerTab[] = ['nav', 'cargo', 'codex', 'log', 'debug'];

const TAB_ICONS: Record<BottomDrawerTab, React.ElementType> = {
  nav: Map,
  cargo: Package,
  codex: BookOpen,
  log: FileText,
  game: Save,
  achievements: Trophy,
  debug: Bug,
};

const TAB_LABELS: Record<BottomDrawerTab, string> = {
  nav: 'Nav',
  cargo: 'Cargo',
  codex: 'Codex',
  log: 'Log',
  game: 'Game',
  achievements: 'Goals',
  debug: 'Debug',
};

/** Uncontrolled/controllable state helper used by the drawer and its consumers. */
function useControlledState<T>(
  prop: T | undefined,
  onChange: ((value: T) => void) | undefined,
  defaultValue: T
) {
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const controlled = prop !== undefined;
  const value = controlled ? prop : uncontrolled;
  const setValue = useCallback(
    (next: T) => {
      if (!controlled) {
        setUncontrolled(next);
      }
      onChange?.(next);
    },
    [controlled, onChange]
  );
  return [value, setValue] as const;
}

/** Return the ordered tab list, keeping 'debug' last when it is enabled. */
function resolveTabs(
  tabs: BottomDrawerTab[] | undefined,
  debugEnabled: boolean
): BottomDrawerTab[] {
  const list = (tabs?.length ? tabs : DEFAULT_TABS).filter(
    (tab) => tab !== 'debug' || debugEnabled
  );
  if (debugEnabled && list.includes('debug') && list[list.length - 1] !== 'debug') {
    list.splice(list.indexOf('debug'), 1);
    list.push('debug');
  }
  return list;
}

function renderNavPanel(data: BottomDrawerTabData) {
  return (
    <NavTab
      nodes={data.nodes}
      edges={data.edges}
      currentLocationId={data.currentLocationId}
      activeRoute={data.activeRoute}
      currentEnergy={data.currentEnergy}
      maxEnergy={data.maxEnergy}
      summary={data.summary}
      routeError={data.routeError}
      onEditModeNodeTap={data.onEditModeNodeTap}
      onClearRoute={data.onClearRoute}
      onRemoveStopAtIndex={data.onRemoveStopAtIndex}
      onEngageWarp={data.onEngageWarp}
      onChartFrontierEdge={data.onChartFrontierEdge}
      onSaveRouteSlot={data.onSaveRouteSlot}
      onLoadRouteSlot={data.onLoadRouteSlot}
    />
  );
}

function renderGamePanel(data: BottomDrawerTabData) {
  return <GameTab {...(data.game ?? {})} showWipFeatures={data.showWipFeatures ?? false} />;
}

function renderDebugPanel(data: BottomDrawerTabData) {
  return (
    <DebugTab
      showWipFeatures={data.showWipFeatures ?? false}
      onToggleShowWipFeatures={data.onToggleShowWipFeatures ?? (() => {})}
    />
  );
}

function renderAchievementsPanel(data: BottomDrawerTabData) {
  // The viewModel is computed in App.tsx and passed via drawerData.achievementsViewModel
  // Provide a minimal fallback for type safety (should never be used in practice).
  const fallbackViewModel: AchievementsViewModel = {
    items: [],
    unlockedCount: 0,
    totalCount: 0,
    nextGoal: null,
  };
  return <AchievementsTab viewModel={data.achievementsViewModel ?? fallbackViewModel} />;
}

function renderDrawerPanel(tab: BottomDrawerTab, data: BottomDrawerTabData) {
  switch (tab) {
    case 'nav':
      return renderNavPanel(data);
    case 'cargo':
      return <CargoTab cargoHold={data.cargoHold} />;
    case 'codex':
      return <CodexTab discoveredElementIds={data.discoveredElementIds ?? []} />;
    case 'log':
      return <LogTab logEntries={data.logEntries} />;
    case 'game':
      return renderGamePanel(data);
    case 'achievements':
      return renderAchievementsPanel(data);
    case 'debug':
      return renderDebugPanel(data);
  }
}

interface BottomDrawerHandleProps {
  activeTab: BottomDrawerTab;
  drawerState: DrawerState;
  onToggle: () => void;
  onCollapse: () => void;
}

/**
 * BottomDrawerHandle — persistent drag/toggle handle.
 * `touch-action: none` is applied to this element only so pointer swipes drive
 * collapse/expand without affecting scrolling inside the tab panels.
 */
function BottomDrawerHandle({
  activeTab,
  drawerState,
  onToggle,
  onCollapse,
}: BottomDrawerHandleProps) {
  const [pointerStartY, setPointerStartY] = useState<number | null>(null);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => setPointerStartY(e.clientY),
    []
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointerStartY === null) {
        return;
      }
      const delta = e.clientY - pointerStartY;
      setPointerStartY(null);
      if (drawerState === 'collapsed') {
        if (delta < -SWIPE_THRESHOLD_PX) {
          onToggle();
        }
      } else if (delta > SWIPE_THRESHOLD_PX) {
        onCollapse();
      }
    },
    [drawerState, onCollapse, onToggle, pointerStartY]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onToggle();
      }
    },
    [onToggle]
  );

  return (
    <div
      role="button"
      aria-label={
        drawerState === 'collapsed'
          ? `Expand drawer, ${TAB_LABELS[activeTab]} tab`
          : `Collapse drawer`
      }
      tabIndex={0}
      className={cn(
        'flex items-center justify-between gap-2 px-3 py-1.5',
        'touch-none touch-manipulation select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
      )}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClick={onToggle}
      onKeyDown={handleKeyDown}
    >
      <div className="h-1.5 w-[100px] rounded-full bg-muted" />
      {drawerState !== 'collapsed' && (
        <BottomDrawerHandleTitle activeTab={activeTab} onCollapse={onCollapse} />
      )}
    </div>
  );
}

function BottomDrawerHandleTitle({
  activeTab,
  onCollapse,
}: {
  activeTab: BottomDrawerTab;
  onCollapse: () => void;
}) {
  return (
    <>
      <span className="truncate text-[10px] font-medium text-muted-foreground">
        {TAB_LABELS[activeTab]}
      </span>
      <ActionButton
        variant="ghost"
        iconOnly
        size="sm"
        onClick={onCollapse}
        aria-label="Collapse drawer"
      >
        <X className="h-4 w-4" />
      </ActionButton>
    </>
  );
}

interface BottomDrawerTabBarProps {
  activeTab: BottomDrawerTab;
  tabs: BottomDrawerTab[];
  drawerData: BottomDrawerTabData;
  drawerState: DrawerState;
  onTabChange: (tab: BottomDrawerTab) => void;
}

/** Persistent tab bar plus the scrollable tab panels. */
function BottomDrawerTabBar({
  activeTab,
  tabs,
  drawerData,
  drawerState,
  onTabChange,
}: BottomDrawerTabBarProps) {
  return (
    <Tabs value={activeTab} onValueChange={onTabChange} className="flex h-full min-h-0 flex-col">
      <TabsList className="flex items-center gap-1 overflow-x-auto rounded-none bg-muted p-1">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab];
          const isWipTab = FEATURE_REGISTRY.drawerTabs[tab]?.readiness === 'wip';
          return (
            <TabsTrigger
              key={tab}
              value={tab}
              aria-label={TAB_LABELS[tab]}
              className="flex min-h-[44px] min-w-[44px] flex-col items-center gap-1 rounded-sm px-2 py-1.5 text-xs font-medium data-[state=active]:text-primary"
            >
              <Icon className="h-4 w-4" />
              <span className="leading-none">{TAB_LABELS[tab]}</span>
              {isWipTab && (
                <StatusBadge tone="alert" compact data-testid="wip-badge">
                  WIP
                </StatusBadge>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {drawerState !== 'collapsed' &&
        tabs.map((tab) => (
          <TabsContent
            key={tab}
            value={tab}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            {renderDrawerPanel(tab, drawerData)}
          </TabsContent>
        ))}
    </Tabs>
  );
}

/**
 * BottomDrawer — reusable, strictly non-modal, collapsible tabbed drawer.
 *
 * Three display states, all driven by CSS height transitions inside the parent
 * (no portals, no scroll locks, no focus traps, no position: fixed):
 *  - collapsed:   drag handle + tab bar in a compact dock at the bottom
 *  - expanded:    ~55% height with a scrollable active tab panel
 *  - fullscreen:  fills the screen below the top status bar (Nav tab only)
 *
 * Supports controlled (activeTab, drawerState, onTabChange, onDrawerStateChange)
 * and uncontrolled (defaultTab, defaultState) usage.
 */
export function BottomDrawer({
  tabs: tabsProp,
  debugEnabled = true,
  drawerData = {},
  activeTab: activeTabProp,
  onTabChange,
  defaultTab = 'nav',
  drawerState: drawerStateProp,
  onDrawerStateChange,
  defaultState = 'collapsed',
  className,
}: BottomDrawerProps) {
  const tabs = resolveTabs(tabsProp, debugEnabled);
  const [activeTab, setActiveTab] = useControlledState(activeTabProp, onTabChange, defaultTab);
  const [drawerState, setDrawerState] = useControlledState(
    drawerStateProp,
    onDrawerStateChange,
    defaultState
  );

  const collapse = useCallback(() => setDrawerState('collapsed'), [setDrawerState]);

  const handleTabChange = useCallback(
    (next: BottomDrawerTab) => {
      if (next === activeTab) {
        // Tapping the active tab always collapses the drawer.
        setDrawerState('collapsed');
        return;
      }
      setActiveTab(next);
      setDrawerState(next === 'nav' ? 'fullscreen' : 'expanded');
    },
    [activeTab, setActiveTab, setDrawerState]
  );

  const handleToggle = useCallback(() => {
    setDrawerState(
      drawerState === 'collapsed' ? (activeTab === 'nav' ? 'fullscreen' : 'expanded') : 'collapsed'
    );
  }, [activeTab, drawerState, setDrawerState]);

  const heightClass =
    drawerState === 'collapsed' ? 'h-[52px]' : drawerState === 'expanded' ? 'h-[55%]' : 'flex-1';

  return (
    <div
      data-testid="bottom-drawer"
      className={cn(
        'flex flex-col overflow-hidden border-t border-border bg-background',
        'transition-all duration-200 ease-out',
        heightClass,
        className
      )}
    >
      <BottomDrawerHandle
        activeTab={activeTab}
        drawerState={drawerState}
        onToggle={handleToggle}
        onCollapse={collapse}
      />
      <BottomDrawerTabBar
        activeTab={activeTab}
        tabs={tabs}
        drawerData={drawerData}
        drawerState={drawerState}
        onTabChange={handleTabChange}
      />
    </div>
  );
}
