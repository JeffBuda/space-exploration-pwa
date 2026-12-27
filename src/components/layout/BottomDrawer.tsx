import { noop } from '@/lib/noop';
import { useCallback, useState } from 'react';
import { Tabs, TabsList, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { type DrawerTabId } from '@/lib/featureFlags';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawer/drawerPanels';
import { ShellTabTrigger } from './drawer/ShellTabTrigger';
import { panelForShellTab, shellTabFor, visibleShellTabs, type ShellTabId } from '@/lib/shellTabs';
import { BottomDrawerHeader } from './drawer/BottomDrawerHeader';

export type BottomDrawerTab = DrawerTabId;
export type { DrawerTabId } from '@/lib/featureFlags';
export type { BottomDrawerTabData } from './drawer/drawerTabData';

export type DrawerState = 'collapsed' | 'expanded' | 'fullscreen';

/** Renders one tab's panel. `onCollapse` closes the drawer (e.g. after Engage Warp). */
export type DrawerPanelRenderer = (tab: BottomDrawerTab, onCollapse: () => void) => React.ReactNode;

interface BottomDrawerProps {
  /** Panels the shell offers; the tab bar shows each shell tab that has one. */
  tabs?: BottomDrawerTab[];
  /** Drawer content data, keyed by tab. */
  drawerData?: BottomDrawerTabData;
  /** Panel renderer injected by the shell; defaults to rendering `drawerData`. */
  renderPanel?: DrawerPanelRenderer;
  /** Controlled active tab. */
  activeTab?: BottomDrawerTab;
  onTabChange?: (tab: BottomDrawerTab) => void;
  /** Default active tab when uncontrolled. @default 'cargo' */
  defaultTab?: BottomDrawerTab;
  /** Controlled drawer state. */
  drawerState?: DrawerState;
  onDrawerStateChange?: (state: DrawerState) => void;
  /** Default drawer state when uncontrolled. @default 'collapsed' */
  defaultState?: DrawerState;
  /** Soft keyboard up: hide the header and tab bar and fill the height. */
  keyboardOpen?: boolean;
  className?: string;
}

const DEFAULT_PANELS: BottomDrawerTab[] = [
  'cargo',
  'chat',
  'probes',
  'log',
  'financials',
  'loans',
  'notes',
  'hackedBots',
  'game',
  'achievements',
];

function countReadyDeliveries(data: BottomDrawerTabData): number {
  return (data.contracts ?? []).filter((item) => item.atDestination && !item.blockReason).length;
}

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

/**
 * Collapsed drawer = the tab bar alone (3.5rem), flush on the screen edge. It deliberately ignores
 * the iOS home-indicator inset (`--sab`, 34px) so the map reclaims that strip.
 */
export const DRAWER_BAR_HEIGHT_CLASS = 'h-14';

/**
 * The home-indicator pill covers the bottom 13px of the screen. The tabs stay centred in what the
 * extra bottom padding leaves, so 10px of padding (capped by the inset, so 0 on phones without a
 * pill) lifts the icons and labels 5px, to 15px above the edge.
 */
const TAB_BAR_CLASS =
  'mt-auto flex h-14 w-full shrink-0 items-center gap-1 rounded-none border-t border-border p-1 pb-[calc(0.25rem+min(var(--sab),0.625rem))]';

const DRAWER_HEIGHT_CLASS: Record<DrawerState, string> = {
  collapsed: DRAWER_BAR_HEIGHT_CLASS,
  expanded: 'h-1/2',
  fullscreen: 'h-full',
};

/** Sheet classes: while typing it fills the (keyboard-shrunk) stage height — no half-height. */
function drawerSheetClassName(
  keyboardOpen: boolean | undefined,
  isOpen: boolean,
  drawerState: DrawerState
): string {
  return cn(
    'pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col overflow-hidden border-t border-border bg-background',
    'transition-[height] duration-250 ease-out motion-reduce:transition-none',
    isOpen && 'border-t-2 border-primary shadow-[0_-8px_28px_hsl(var(--primary)/0.4)]',
    keyboardOpen && isOpen ? 'h-full' : DRAWER_HEIGHT_CLASS[drawerState]
  );
}

function shellBadge(tab: ShellTabId, ready: number, unread: number): number {
  if (tab === 'missions') return ready;
  return tab === 'comms' ? unread : 0;
}

interface BottomDrawerTabsProps {
  activeTab: BottomDrawerTab;
  tabs: ShellTabId[];
  /** Deliveries ready to complete (Missions badge). */
  readyDeliveries: number;
  unreadLogAlerts: number;
  renderPanel: DrawerPanelRenderer;
  drawerState: DrawerState;
  /** A tab was pressed: open it, switch to it, or collapse when it is already active. */
  onTabPress: (tab: ShellTabId) => void;
  onCollapse: () => void;
  onToggleHeight: () => void;
  /** Soft keyboard up: the header (gripper, title, chevron, close) and tab bar are not rendered. */
  keyboardOpen?: boolean;
}

/**
 * Header + scrollable panel above a tab bar that is pinned to the bottom of the
 * sheet, so the tabs never move while the sheet slides open and shut.
 */
function BottomDrawerTabs({
  activeTab,
  tabs,
  readyDeliveries,
  unreadLogAlerts,
  renderPanel,
  drawerState,
  onTabPress,
  onCollapse,
  onToggleHeight,
  keyboardOpen,
}: BottomDrawerTabsProps) {
  const isOpen = drawerState !== 'collapsed';
  // Collapsed, no tab is active: the screen in the viewport is where the player is.
  const shellTab = isOpen ? shellTabFor(activeTab) : 'closed';
  return (
    <Tabs value={shellTab} onValueChange={noop} className="flex h-full min-h-0 flex-col">
      {isOpen && !keyboardOpen ? (
        <BottomDrawerHeader
          activeTab={shellTabFor(activeTab)}
          height={drawerState === 'fullscreen' ? 'full' : 'half'}
          onCollapse={onCollapse}
          onToggleHeight={onToggleHeight}
        />
      ) : null}
      {isOpen ? (
        <TabsContent
          value={shellTab}
          className="scrollbar-visible mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {renderPanel(activeTab, onCollapse)}
        </TabsContent>
      ) : null}
      {keyboardOpen ? null : (
        <TabsList className={TAB_BAR_CLASS}>
          {tabs.map((tab) => (
            <ShellTabTrigger
              key={tab}
              tab={tab}
              onPress={onTabPress}
              badge={shellBadge(tab, readyDeliveries, unreadLogAlerts)}
            />
          ))}
        </TabsList>
      )}
    </Tabs>
  );
}

/**
 * BottomDrawer — reusable, collapsible tabbed drawer rendered as an OVERLAY.
 *
 * It is absolutely positioned over the screen (above the content and action
 * dock in z-order), so opening it never reflows the screen underneath; the
 * screen reserves only the collapsed tab-bar height. A scrim dims the content
 * behind an open drawer and tapping it collapses the drawer.
 *  - collapsed:   the tab bar alone, pinned to the bottom edge
 *  - expanded:    half (50%) of the stage with a scrollable active tab panel (chevron only)
 *  - fullscreen:  fills the stage below the top HUD; every tab opens here by default
 *
 * Supports controlled (activeTab, drawerState, onTabChange, onDrawerStateChange)
 * and uncontrolled (defaultTab, defaultState) usage.
 */
export function BottomDrawer({
  tabs: tabsProp,
  drawerData = {},
  renderPanel,
  activeTab: activeTabProp,
  onTabChange,
  defaultTab = 'cargo',
  drawerState: drawerStateProp,
  onDrawerStateChange,
  defaultState = 'collapsed',
  keyboardOpen,
  className,
}: BottomDrawerProps) {
  const tabs = visibleShellTabs(tabsProp ?? DEFAULT_PANELS);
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
    (next: ShellTabId) => {
      // Tapping the active tab of an open drawer closes it back to the screen.
      if (drawerState !== 'collapsed' && next === shellTabFor(activeTab)) {
        collapse();
        return;
      }
      setActiveTab(panelForShellTab(next, activeTab));
      // Every tab opens the drawer at full height; the chevron can still shrink it to half.
      setDrawerState('fullscreen');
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
        className={drawerSheetClassName(keyboardOpen, isOpen, drawerState)}
      >
        <BottomDrawerTabs
          activeTab={activeTab}
          tabs={tabs}
          readyDeliveries={countReadyDeliveries(drawerData)}
          unreadLogAlerts={drawerData.unreadLogAlerts ?? 0}
          renderPanel={
            renderPanel ??
            ((tab, collapseDrawer) => renderDrawerPanel(tab, drawerData, collapseDrawer))
          }
          drawerState={drawerState}
          keyboardOpen={keyboardOpen}
          onTabPress={handleTabPress}
          onCollapse={collapse}
          onToggleHeight={toggleHeight}
        />
      </div>
    </div>
  );
}
