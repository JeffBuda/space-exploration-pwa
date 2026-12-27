import { useRef } from 'react';
import { HelpSlot, type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { FOLDS_WHEN_EMPTY_CLASS } from '@/lib/sheetDock';
import { cn } from '@/lib/utils';
import { SplitDivider } from './SplitDivider';

export interface DesktopDeckProps extends HelpSlotProps {
  /** The active screen. */
  children: React.ReactNode;
  actionDock?: React.ReactNode;
  /** The tab rail (with its sheet) along the bottom of the stage. */
  rail: React.ReactNode;
  /** The always-visible Log/StarBot column on the far right. */
  side: React.ReactNode;
  /** Persisted split/density preferences (owned by the shell so the HUD can share the density). */
  desktop: DesktopPrefsApi;
}

/**
 * DesktopDeck — the ≥1280px layout: the mobile column (active screen, help strip, action dock,
 * tab rail) as a stage on the left, a drag-resizable divider, and the Log/StarBot side pane.
 */
export function DesktopDeck({
  children,
  helpAlert,
  actionDock,
  rail,
  side,
  desktop,
}: DesktopDeckProps) {
  const deckRef = useRef<HTMLDivElement>(null);
  const { splitPercent } = desktop.prefs;
  return (
    <div ref={deckRef} data-testid="desktop-deck" className="flex min-h-0 flex-1 overflow-hidden">
      <section
        data-testid="deck-stage"
        aria-label="Stage"
        style={{ flexBasis: `${splitPercent}%` }}
        className="relative flex min-h-0 min-w-0 flex-col"
      >
        <ScrollRegion
          data-testid="screen-main"
          aria-label="Active screen"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {children}
        </ScrollRegion>
        <HelpSlot helpAlert={helpAlert} />
        {actionDock ? (
          <div
            data-testid="screen-action-dock"
            className={cn(
              'desktop-action-dock flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1',
              FOLDS_WHEN_EMPTY_CLASS
            )}
          >
            {actionDock}
          </div>
        ) : null}
        {rail}
      </section>
      <SplitDivider
        containerRef={deckRef}
        percent={splitPercent}
        onChange={desktop.setSplitPercent}
        onReset={desktop.reset}
      />
      {side}
    </div>
  );
}
