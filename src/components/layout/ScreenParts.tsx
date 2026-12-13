import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TopHudBar } from '@/components/game/TopHudBar';
import { HelpSlot, type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { HudStats } from '@/lib/hudStats';
import { DRAWER_BAR_HEIGHT_CLASS } from './BottomDrawer';
import { ScrollRegion } from '@/components/ui/ScrollRegion';

interface ScreenStatusBarSlotProps {
  showStatusBar: boolean;
  /** Soft keyboard up: no HUD row at all (not even the menu-only slim row). */
  keyboardOpen?: boolean;
  displaySystemName: string;
  credits: number;
  energy: number;
  hudTitle?: string;
  hudStats?: HudStats;
  /** Phone `⋯` menu for the HUD's title row. */
  menu?: ReactNode;
}

export function ScreenStatusBarSlot({
  keyboardOpen,
  showStatusBar,
  displaySystemName,
  credits,
  energy,
  hudTitle,
  hudStats,
  menu,
}: ScreenStatusBarSlotProps) {
  if (keyboardOpen) return null;
  if (!showStatusBar) {
    // No HUD (pre-game gate): the `⋯` menu keeps its own slim row so Game stays reachable.
    return menu ? (
      <div
        data-app-chrome="top"
        className="flex shrink-0 justify-end px-2 pt-[max(var(--sat),0.5rem)] xl:hidden"
      >
        {menu}
      </div>
    ) : null;
  }
  return (
    <TopHudBar
      systemName={hudTitle ?? displaySystemName}
      locationName={hudTitle ? displaySystemName : undefined}
      credits={credits}
      energy={energy}
      stats={hudStats}
      menu={menu}
    />
  );
}

interface ScreenMainProps {
  children: ReactNode;
  covered: boolean;
}

/**
 * ScreenMain — the scrollable middle viewport. It always fills the space between
 * the HUD and the action dock and never resizes: the drawer overlays it. While the open
 * drawer covers it, it is `inert` so it cannot be focused or tapped through the scrim.
 */
function ScreenMain({ children, covered }: ScreenMainProps) {
  return (
    <ScrollRegion
      data-testid="screen-main"
      data-ux-scroll-region="main"
      aria-label="Active screen"
      className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"
      inert={covered}
    >
      {children}
    </ScrollRegion>
  );
}

interface ScreenColumnProps extends HelpSlotProps {
  children: ReactNode;
  covered: boolean;
  /** Soft keyboard up: the reserved tab-bar spacer collapses with the tab bar. */
  keyboardOpen?: boolean;
  actionDock?: ReactNode;
  /** The overlay drawer (collapsed tab bar + sheet). */
  drawer: ReactNode;
}

/**
 * ScreenColumn — the single-column stage below the HUD: scrollable content, help bar,
 * action dock, and the drawer's reserved tab-bar height. This is the mobile layout.
 */
export function ScreenColumn({
  children,
  covered,
  keyboardOpen,
  nextStrip,
  helpAlert,
  actionDock,
  drawer,
}: ScreenColumnProps) {
  return (
    <div data-testid="screen-stage" className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <ScreenMain covered={covered}>{children}</ScreenMain>
      <HelpSlot nextStrip={nextStrip} helpAlert={helpAlert} covered={covered} />
      {actionDock ? (
        <div
          data-testid="screen-action-dock"
          className="flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1 [&_button]:min-h-[48px]"
          inert={covered}
        >
          {actionDock}
        </div>
      ) : null}
      {/* Reserves the collapsed tab bar so the overlay drawer never covers the dock at rest. */}
      {keyboardOpen ? null : (
        <div
          aria-hidden="true"
          data-testid="drawer-dock-spacer"
          className={cn('shrink-0', DRAWER_BAR_HEIGHT_CLASS)}
        />
      )}
      {drawer}
    </div>
  );
}
