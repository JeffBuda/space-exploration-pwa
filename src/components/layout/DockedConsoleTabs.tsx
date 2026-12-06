import { Tabs, TabsList, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { DrawerTabTrigger, type BottomDrawerTab, type DrawerPanelRenderer } from './BottomDrawer';

export interface DockedConsoleTabsProps {
  /** Console tabs (the Nav map lives in its own pane, so it is not listed here). */
  tabs: BottomDrawerTab[];
  /** Shared active tab; falls back to the first console tab when it is not listed. */
  activeTab: BottomDrawerTab;
  onTabChange: (tab: BottomDrawerTab) => void;
  renderPanel: DrawerPanelRenderer;
  unreadLogAlerts?: number;
  className?: string;
}

function ignoreCollapse(): void {}

/** DockedConsoleTabs — the always-open tab console used by the desktop command deck. */
export function DockedConsoleTabs({
  tabs,
  activeTab,
  onTabChange,
  renderPanel,
  unreadLogAlerts = 0,
  className,
}: DockedConsoleTabsProps) {
  const active = tabs.includes(activeTab) ? activeTab : tabs[0];
  return (
    <Tabs
      value={active}
      data-testid="docked-console"
      className={cn('flex min-h-0 flex-col border-t border-border bg-card', className)}
    >
      {tabs.map((tab) => (
        <TabsContent
          key={tab}
          value={tab}
          className="mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {renderPanel(tab, ignoreCollapse)}
        </TabsContent>
      ))}
      <TabsList className="flex h-14 w-full shrink-0 items-center gap-1 rounded-none border-t border-border p-1">
        {tabs.map((tab) => (
          <DrawerTabTrigger
            key={tab}
            tab={tab}
            onPress={onTabChange}
            unread={tab === 'log' ? unreadLogAlerts : 0}
          />
        ))}
      </TabsList>
    </Tabs>
  );
}
