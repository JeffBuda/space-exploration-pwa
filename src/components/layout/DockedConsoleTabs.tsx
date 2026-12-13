import { noop } from '@/lib/noop';
import { useRef } from 'react';
import { Tabs, TabsList, TabsContent } from '@/components/ui/tabs';
import { COMMAND_MAIN_MIN_PX, drawerMaxForPane } from '@/lib/desktopPrefs';
import { cn } from '@/lib/utils';
import { type BottomDrawerTab, type DrawerPanelRenderer } from './BottomDrawer';
import { DrawerTabTrigger } from './drawer/DrawerTabTrigger';
import { DrawerGripper } from './DrawerGripper';

export interface DockedConsoleTabsProps {
  /** Console tabs (the Nav map lives in its own pane, so it is not listed here). */
  tabs: BottomDrawerTab[];
  /** Shared active tab; falls back to the first console tab when it is not listed. */
  activeTab: BottomDrawerTab;
  onTabChange: (tab: BottomDrawerTab) => void;
  renderPanel: DrawerPanelRenderer;
  unreadLogAlerts?: number;
  /** Console height in px (gripper + tab strip + panel). */
  heightPx: number;
  onHeightChange: (heightPx: number) => void;
  onHeightReset: () => void;
  className?: string;
}

/**
 * DockedConsoleTabs — the always-open tab console used by the desktop command deck: a gripper
 * on its top edge (drag to resize), a compact tab strip, then the scrollable active panel.
 */
export function DockedConsoleTabs({
  tabs,
  activeTab,
  onTabChange,
  renderPanel,
  unreadLogAlerts = 0,
  heightPx,
  onHeightChange,
  onHeightReset,
  className,
}: DockedConsoleTabsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const active = tabs.includes(activeTab) ? activeTab : tabs[0];
  // An unmeasured pane (0px) means "no known limit": only the absolute bounds apply.
  const getMaxPx = () => {
    const measured = rootRef.current?.parentElement?.clientHeight ?? 0;
    return drawerMaxForPane(measured > 0 ? measured : Infinity);
  };
  return (
    <Tabs
      ref={rootRef}
      value={active}
      data-testid="docked-console"
      // The cap keeps the active screen above the console usable when the window gets short.
      style={{ height: heightPx, maxHeight: `calc(100% - ${COMMAND_MAIN_MIN_PX}px)` }}
      className={cn(
        'flex min-h-0 shrink-0 flex-col overflow-hidden border-t border-border bg-card',
        className
      )}
    >
      <DrawerGripper
        heightPx={heightPx}
        getMaxPx={getMaxPx}
        onChange={onHeightChange}
        onReset={onHeightReset}
      />
      <TabsList className="flex h-8 w-full shrink-0 items-center justify-start gap-0.5 rounded-none border-b border-border bg-card px-1.5 py-0">
        {tabs.map((tab) => (
          <DrawerTabTrigger
            key={tab}
            tab={tab}
            compact
            onPress={onTabChange}
            unread={tab === 'log' ? unreadLogAlerts : 0}
          />
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent
          key={tab}
          value={tab}
          data-ux-scroll-region="console-panel"
          // StarBot manages its own insets (feed, command bar); the other panels have none.
          className={cn(
            'scrollbar-visible mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain',
            tab !== 'chat' && 'p-2'
          )}
        >
          {renderPanel(tab, noop)}
        </TabsContent>
      ))}
    </Tabs>
  );
}
