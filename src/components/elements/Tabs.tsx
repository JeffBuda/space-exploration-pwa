import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export interface ElementalTab {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ElementalTabsProps {
  tabs: ElementalTab[];
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  equalWidth?: boolean;
  className?: string;
}

/**
 * Tabs — elemental tab navigation with 44px touch hit targets on a narrow
 * 390px viewport. Supports equal-width or scrollable layout, 2-tab and
 * 4-tab configurations, and disabled tabs.
 */
function ElementalTabs({
  tabs,
  defaultValue,
  onValueChange,
  equalWidth = false,
  className,
}: ElementalTabsProps) {
  return (
    <Tabs defaultValue={defaultValue} onValueChange={onValueChange} className={className}>
      <TabsList
        data-ux-layout-group="tabs"
        className={cn(
          'flex h-auto items-center gap-1 overflow-x-auto rounded-md bg-muted p-1',
          equalWidth ? 'w-full' : 'max-w-fit'
        )}
      >
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className={cn(
              'min-h-[44px] min-w-[44px] px-3 py-1.5 text-xs font-medium whitespace-nowrap ring-offset-background transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs',
              equalWidth ? 'flex-1 text-center' : undefined
            )}
            disabled={tab.disabled}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="mt-2 ring-offset-background">
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Content for {tab.label}</p>
            <p className="text-label text-secondary-foreground/60">
              Swipe horizontally to scroll the tab bar.
            </p>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}

export { ElementalTabs };
