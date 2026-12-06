import { useCallback, useState } from 'react';
import { Bug, BookOpen, ChevronUp, FileText, Map, Package, Save, Trophy, X } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import { FEATURE_REGISTRY, type DrawerTabId } from '@/lib/featureFlags';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawer/drawerPanels';

export type BottomDrawerTab = DrawerTabId;
export type { DrawerTabId } from '@/lib/featureFlags';
export type { BottomDrawerTabData } from './drawer/drawerPanels';

export type DrawerState = 'collapsed' | 'expanded' | 'fullscreen';

/** Renders one tab's panel. `onCollapse` closes the drawer (e.g. after Engage Warp). */
export type DrawerPanelRenderer = (tab: BottomDrawerTab, onCollapse: () => void) => React.ReactNode;

interface BottomDrawerProps {
  /** Ordered tabs to render. 'debug' is always rendered last when present. */
  tabs?: BottomDrawerTab[];
  /** Whether the Debug tab is available. @default true */
  debugEnabled?: boolean;
  /** Drawer content data, keyed by tab. */
  drawerData?: BottomDrawerTabData;
  /** Panel renderer injected by the shell; defaults to rendering `drawerData`. */
  renderPanel?: DrawerPanelRenderer;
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
  log: 'Debug Log',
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

/** Collapsed drawer = the tab bar alone (3.5rem) plus the iOS home-indicator inset. */
export const DRAWER_BAR_HEIGHT_CLASS = 'h-[calc(3.5rem+var(--sab))]';

const DRAWER_HEIGHT_CLASS: Record<DrawerState, string> = {
  collapsed: DRAWER_BAR_HEIGHT_CLASS,
  expanded: 'h-1/2',
  fullscreen: 'h-full',
};

type DrawerHeight = 'half' | 'full';

interface BottomDrawerHeaderProps {
  activeTab: BottomDrawerTab;
  height: DrawerHeight;
  onCollapse: () => void;
  onToggleHeight: () => void;
}

/** Chevron that flips the open drawer between half and full height. */
function DrawerHeightToggle({ height, onToggle }: { height: DrawerHeight; onToggle: () => void }) {
  const isFull = height === 'full';
  return (
    <ActionButton
      variant="outline"
      iconOnly
      data-testid="drawer-height-toggle"
      data-drawer-height={height}
      className="h-12 min-h-[44px] w-12 min-w-[44px] shrink-0 border-2 border-primary bg-background text-primary hover:bg-primary/20"
      onClick={onToggle}
      aria-label={isFull ? 'Collapse drawer to half height' : 'Expand drawer to full height'}
    >
      <ChevronUp
        className={cn(
          'h-7 w-7 transition-transform duration-200 ease-out motion-reduce:transition-none',
          isFull && 'rotate-180'
        )}
        strokeWidth={3}
      />
    </ActionButton>
  );
}

/**
 * BottomDrawerHeader — title + close button shown while the drawer is open.
 * A downward swipe on it collapses the drawer. `touch-action: none` is applied to
 * this element only, so scrolling inside the tab panels is unaffected.
 */
function BottomDrawerHeader({
  activeTab,
  height,
  onCollapse,
  onToggleHeight,
}: BottomDrawerHeaderProps) {
  const [pointerStartY, setPointerStartY] = useState<number | null>(null);
  const Icon = TAB_ICONS[activeTab];

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointerStartY !== null && e.clientY - pointerStartY > SWIPE_THRESHOLD_PX) {
        onCollapse();
      }
      setPointerStartY(null);
    },
    [onCollapse, pointerStartY]
  );

  return (
    <div
      data-testid="bottom-drawer-header"
      className="relative flex min-h-[50px] shrink-0 touch-none select-none items-center justify-between gap-2 border-b-2 border-primary/60 bg-primary/10 pl-4 pr-1"
      onPointerDown={(e) => setPointerStartY(e.clientY)}
      onPointerUp={handlePointerUp}
    >
      <span
        aria-hidden="true"
        data-testid="bottom-drawer-grabber"
        className="absolute left-1/2 top-1 h-1 w-10 -translate-x-1/2 rounded-full bg-primary/70"
      />
      <span className="flex min-w-0 items-center gap-2 text-base font-bold text-primary">
        <Icon className="h-5 w-5 shrink-0" />
        <span className="truncate">{TAB_LABELS[activeTab]}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <DrawerHeightToggle height={height} onToggle={onToggleHeight} />
        <ActionButton
          variant="outline"
          iconOnly
          className="h-12 min-h-[44px] w-12 min-w-[44px] shrink-0 border-2 border-primary bg-background text-primary hover:bg-primary/20"
          onClick={onCollapse}
          aria-label="Collapse drawer"
        >
          <X className="h-7 w-7" strokeWidth={3} />
        </ActionButton>
      </span>
    </div>
  );
}

interface BottomDrawerTabsProps {
  activeTab: BottomDrawerTab;
  tabs: BottomDrawerTab[];
  unreadLogAlerts: number;
  renderPanel: DrawerPanelRenderer;
  drawerState: DrawerState;
  /** A tab was pressed: open it, switch to it, or collapse when it is already active. */
  onTabPress: (tab: BottomDrawerTab) => void;
  onCollapse: () => void;
  onToggleHeight: () => void;
}

function UnreadBadge({ count }: { count: number }) {
  return (
    <StatusBadge
      tone="destructive"
      compact
      data-testid="log-unread-badge"
      aria-label={`${count} unread alert${count === 1 ? '' : 's'}`}
      className="absolute right-1 top-0.5 h-4 min-w-4 justify-center px-1 text-[10px]"
    >
      {count}
    </StatusBadge>
  );
}

function DrawerTabTrigger({
  tab,
  onPress,
  unread = 0,
}: {
  tab: BottomDrawerTab;
  onPress: (tab: BottomDrawerTab) => void;
  unread?: number;
}) {
  const Icon = TAB_ICONS[tab];
  const isWipTab = FEATURE_REGISTRY.drawerTabs[tab]?.readiness === 'wip';
  return (
    <TabsTrigger
      value={tab}
      aria-label={TAB_LABELS[tab]}
      onClick={() => onPress(tab)}
      className="relative flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center gap-1 rounded-sm px-1 py-1.5 text-[11px] font-medium data-[state=active]:text-primary"
    >
      <Icon className="h-4 w-4" />
      {unread > 0 ? <UnreadBadge count={unread} /> : null}
      <span className="leading-none">{TAB_LABELS[tab]}</span>
      {isWipTab ? (
        <StatusBadge tone="alert" compact data-testid="wip-badge">
          WIP
        </StatusBadge>
      ) : null}
    </TabsTrigger>
  );
}

/**
 * Header + scrollable panel above a tab bar that is pinned to the bottom of the
 * sheet, so the tabs never move while the sheet slides open and shut.
 */
function BottomDrawerTabs({
  activeTab,
  tabs,
  unreadLogAlerts,
  renderPanel,
  drawerState,
  onTabPress,
  onCollapse,
  onToggleHeight,
}: BottomDrawerTabsProps) {
  const isOpen = drawerState !== 'collapsed';
  return (
    <Tabs value={activeTab} onValueChange={noop} className="flex h-full min-h-0 flex-col">
      {isOpen ? (
        <BottomDrawerHeader
          activeTab={activeTab}
          height={drawerState === 'fullscreen' ? 'full' : 'half'}
          onCollapse={onCollapse}
          onToggleHeight={onToggleHeight}
        />
      ) : null}
      {isOpen
        ? tabs.map((tab) => (
            <TabsContent
              key={tab}
              value={tab}
              className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >
              {renderPanel(tab, onCollapse)}
            </TabsContent>
          ))
        : null}
      <TabsList className="mt-auto flex h-14 w-full shrink-0 items-center gap-1 rounded-none border-t border-border p-1">
        {tabs.map((tab) => (
          <DrawerTabTrigger
            key={tab}
            tab={tab}
            onPress={onTabPress}
            unread={tab === 'log' ? unreadLogAlerts : 0}
          />
        ))}
      </TabsList>
    </Tabs>
  );
}

function noop(): void {}

/**
 * BottomDrawer — reusable, collapsible tabbed drawer rendered as an OVERLAY.
 *
 * It is absolutely positioned over the screen (above the content and action
 * dock in z-order), so opening it never reflows the screen underneath; the
 * screen reserves only the collapsed tab-bar height. A scrim dims the content
 * behind an open drawer and tapping it collapses the drawer.
 *  - collapsed:   the tab bar alone, pinned to the bottom edge
 *  - expanded:    half (50%) of the stage with a scrollable active tab panel
 *  - fullscreen:  fills the stage below the top HUD (Nav tab)
 *
 * Supports controlled (activeTab, drawerState, onTabChange, onDrawerStateChange)
 * and uncontrolled (defaultTab, defaultState) usage.
 */
export function BottomDrawer({
  tabs: tabsProp,
  debugEnabled = true,
  drawerData = {},
  renderPanel,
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

  const toggleHeight = useCallback(
    () => setDrawerState(drawerState === 'fullscreen' ? 'expanded' : 'fullscreen'),
    [drawerState, setDrawerState]
  );

  const handleTabPress = useCallback(
    (next: BottomDrawerTab) => {
      if (drawerState !== 'collapsed' && next === activeTab) {
        // Tapping the active tab of an open drawer collapses it.
        collapse();
        return;
      }
      setActiveTab(next);
      setDrawerState(next === 'nav' ? 'fullscreen' : 'expanded');
    },
    [activeTab, collapse, drawerState, setActiveTab, setDrawerState]
  );

  const isOpen = drawerState !== 'collapsed';
  return (
    <div
      data-testid="bottom-drawer-layer"
      className={cn('pointer-events-none absolute inset-0 z-30', className)}
    >
      <div
        data-testid="bottom-drawer-scrim"
        aria-hidden="true"
        onClick={collapse}
        className={cn(
          'absolute inset-0 bg-black/40 transition-opacity duration-200 motion-reduce:transition-none',
          isOpen ? 'pointer-events-auto opacity-100' : 'opacity-0'
        )}
      />
      <div
        data-testid="bottom-drawer"
        className={cn(
          'pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col overflow-hidden border-t border-border bg-background pb-[var(--sab)]',
          'transition-[height] duration-[250ms] ease-out motion-reduce:transition-none',
          isOpen && 'border-t-2 border-primary shadow-[0_-8px_28px_hsl(var(--primary)/0.4)]',
          DRAWER_HEIGHT_CLASS[drawerState]
        )}
      >
        <BottomDrawerTabs
          activeTab={activeTab}
          tabs={tabs}
          unreadLogAlerts={drawerData.unreadLogAlerts ?? 0}
          renderPanel={
            renderPanel ??
            ((tab, collapseDrawer) => renderDrawerPanel(tab, drawerData, collapseDrawer))
          }
          drawerState={drawerState}
          onTabPress={handleTabPress}
          onCollapse={collapse}
          onToggleHeight={toggleHeight}
        />
      </div>
    </div>
  );
}
