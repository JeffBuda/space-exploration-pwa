import * as React from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { X, ChevronDown } from 'lucide-react';

interface DrawerInTabTab {
  value: string;
  label: string;
  disabled?: boolean;
}

interface DrawerInTabProps {
  tabs: DrawerInTabTab[];
  defaultTab?: string;
  onTabChange?: (tab: string) => void;
  drawerContent?: (tab: DrawerInTabTab) => React.ReactNode;
  tabContent?: (tab: DrawerInTabTab) => React.ReactNode;
  drawerTitle?: string;
  className?: string;
}

/**
 * DrawerInTab — elemental pattern: vaul-backed Drawer nested inside each
 * active tab panel. Radix Tabs unmounts inactive content, so switching tabs
 * cleanly removes any open drawer (no orphaned state) while the tab bar
 * preserves its own selection.
 */
function DrawerInTab({
  tabs,
  defaultTab = 'tab-a',
  onTabChange,
  drawerContent,
  tabContent,
  drawerTitle = 'Detail Sheet',
  className,
}: DrawerInTabProps) {
  return (
    <Tabs
      defaultValue={defaultTab}
      onValueChange={onTabChange}
      className={cn('flex flex-col gap-3', className)}
    >
      <TabsList className="flex items-center gap-1 overflow-x-auto rounded-md bg-muted p-1">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className={cn(
              'min-h-[44px] min-w-[44px] flex-1 whitespace-nowrap px-3 py-1.5 text-center text-xs font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm'
            )}
            disabled={tab.disabled}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="mt-0">
          <TabWithDrawer
            tab={tab}
            drawerContent={drawerContent}
            drawerTitle={drawerTitle}
            tabContent={tabContent}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** A single tab panel that hosts a nested Vaul drawer. */
function TabWithDrawer({
  tab,
  drawerContent,
  drawerTitle,
  tabContent,
}: {
  tab: DrawerInTabTab;
  drawerContent?: (tab: DrawerInTabTab) => React.ReactNode;
  drawerTitle: string;
  tabContent?: (tab: DrawerInTabTab) => React.ReactNode;
}) {
  const drawerInnerContent = drawerContent ? drawerContent(tab) : null;
  const tabPanelContent = tabContent ? tabContent(tab) : defaultTabPanel(tab);

  return (
    <div className="space-y-2">
      {tabPanelContent}
      {drawerInnerContent ? (
        <Drawer snapPoints={[0.25, 0.5, 0.75]} activeSnapPoint={0.25}>
          <DrawerTrigger asChild>
            <button
              type="button"
              className={cn(
                'flex min-h-[44px] w-full min-w-[44px] items-center justify-center gap-1 rounded-md bg-primary py-2 text-sm font-medium text-primary-foreground shadow-sm active:bg-primary-active'
              )}
              aria-label={`Open detail sheet for ${tab.label}`}
            >
              <ChevronDown className="h-3.5 w-3.5" /> View Details
            </button>
          </DrawerTrigger>
          <DrawerContent className="fixed inset-x-0 bottom-0 z-50 max-h-[65vh] overscroll-contain rounded-t-xl border bg-card text-card-foreground shadow-lg">
            <DrawerHeader className="grid gap-1.5 p-3 text-center sm:text-left">
              <DrawerTitle>{drawerTitle}</DrawerTitle>
              <DrawerDescription className="text-[10px]">
                Nested drawer opened from the active tab.
              </DrawerDescription>
            </DrawerHeader>
            <div className="flex max-h-[40vh] flex-col gap-2 overflow-y-auto overscroll-contain p-3 pt-0">
              {drawerInnerContent}
            </div>
            <DrawerClose asChild>
              <button
                type="button"
                className="absolute right-2 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </DrawerClose>
          </DrawerContent>
        </Drawer>
      ) : null}
    </div>
  );
}

function defaultTabPanel(tab: DrawerInTabTab) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Content for {tab.label}</p>
      <div className="space-y-2 rounded-lg border bg-card p-3">
        <p className="text-[10px] text-secondary-foreground/60">
          Tab body for <span className="font-medium text-foreground">{tab.label}</span> — hosts a
          nested drawer trigger.
        </p>
      </div>
    </div>
  );
}

export { DrawerInTab };
