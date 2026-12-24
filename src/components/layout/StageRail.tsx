import { useRef, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { Tabs, TabsContent, TabsList } from '@/components/ui/tabs';
import { drawerMaxForPane } from '@/lib/desktopPrefs';
import { type BottomDrawerTab, type DrawerPanelRenderer } from './BottomDrawer';
import { DrawerGripper } from './DrawerGripper';
import { DrawerTabTrigger } from './drawer/DrawerTabTrigger';
import { TAB_LABELS } from './drawer/tabMeta';

export interface StageRailProps {
  /** Tabs on the rail; the Log and StarBot live in the side pane instead. */
  tabs: BottomDrawerTab[];
  activeTab: BottomDrawerTab;
  /** True while the sheet is open over the stage. */
  open: boolean;
  /** Hacked bots stopped on a fault, shown as a count on the Hacked Bots tab. */
  botFaults?: number;
  /** A tab was pressed: the shell opens it, switches to it, or closes the sheet. */
  onTabPress: (tab: BottomDrawerTab) => void;
  onClose: () => void;
  renderPanel: DrawerPanelRenderer;
  heightPx: number;
  /** Fill the stage above the rail (the Nav map needs the room) instead of using `heightPx`. */
  fill?: boolean;
  onHeightChange: (heightPx: number) => void;
  onHeightReset: () => void;
}

interface RailSheetProps extends Omit<
  StageRailProps,
  'tabs' | 'open' | 'onTabPress' | 'botFaults'
> {
  getMaxPx: () => number;
}

/** Leaves the HUD, the rail and a margin of the active screen visible above the sheet. */
const SHEET_MAX = 'calc(var(--shell-height) - 8rem)';

/** The inspect sheet: slides over the stage above the rail, never over the side pane. */
function RailSheet({ activeTab, onClose, renderPanel, heightPx, fill, ...resize }: RailSheetProps) {
  return (
    <section
      data-testid="stage-rail-sheet"
      aria-label={`${TAB_LABELS[activeTab]} panel`}
      style={{ height: fill ? SHEET_MAX : heightPx, maxHeight: SHEET_MAX }}
      className="absolute inset-x-0 bottom-full z-20 flex flex-col overflow-hidden border-t-2 border-primary bg-background shadow-[0_-8px_28px_hsl(var(--primary)/0.4)]"
    >
      {fill ? null : (
        <DrawerGripper
          label="Resize panel height"
          heightPx={heightPx}
          getMaxPx={resize.getMaxPx}
          onChange={resize.onHeightChange}
          onReset={resize.onHeightReset}
        />
      )}
      <div className="desktop-pane-header flex shrink-0 items-center justify-between border-b border-border px-3 py-1">
        <span className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
          {TAB_LABELS[activeTab]}
        </span>
        <ActionButton variant="ghost" size="icon" aria-label="Close panel" onClick={onClose}>
          <X className="h-4 w-4" />
        </ActionButton>
      </div>
      <TabsContent
        value={activeTab}
        className="scrollbar-visible mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="h-full min-h-0">{renderPanel(activeTab, onClose)}</div>
      </TabsContent>
    </section>
  );
}

/**
 * StageRail — the tab strip along the bottom of the desktop stage. A pressed tab opens its
 * panel as a sheet over the active screen (the same overlay model as the phone drawer), so
 * Cargo, Financials, Nav and the rest can be inspected without leaving the screen.
 */
export function StageRail({ tabs, open, onTabPress, botFaults = 0, ...sheet }: StageRailProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // An unmeasured stage (0px) means "no known limit": only the absolute bounds apply.
  const getMaxPx = () => {
    const measured = rootRef.current?.parentElement?.clientHeight ?? 0;
    return drawerMaxForPane(measured > 0 ? measured : Infinity);
  };
  // Escape is a shortcut for the sheet's Close button, from the tab strip or the sheet itself.
  const onKeyDown = (e: KeyboardEvent) => {
    if (open && e.key === 'Escape') sheet.onClose();
  };
  return (
    <Tabs
      ref={rootRef}
      onKeyDown={onKeyDown}
      value={open ? sheet.activeTab : ''}
      data-testid="stage-rail"
      className="relative shrink-0 border-t border-border bg-card"
    >
      {open ? <RailSheet {...sheet} getMaxPx={getMaxPx} /> : null}
      <TabsList className="flex h-9 w-full items-center justify-center gap-1 rounded-none bg-card px-1.5 py-0">
        {tabs.map((tab) => (
          <DrawerTabTrigger
            key={tab}
            tab={tab}
            compact
            onPress={onTabPress}
            faults={tab === 'hackedBots' ? botFaults : 0}
          />
        ))}
      </TabsList>
    </Tabs>
  );
}
