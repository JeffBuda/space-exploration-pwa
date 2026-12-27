import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { DockSettleScope } from '@/components/layout/DockSettleScope';
import { SHEET_WIDTH_CLASS } from '@/lib/sheetDock';
import { cn } from '@/lib/utils';

export type PhaseSheetSize = 'standard' | 'tall';

export interface PhaseSheetProps {
  /** Accessible name and header text of the sheet. */
  title: string;
  /** A caption under the title, e.g. the system the ship is docked at. */
  caption?: string;
  /**
   * Active timers, minigames, mining and ambush loops: the sheet cannot be minimized and a tap
   * on the scrim does nothing. On a phone the map under it is inert; on desktop there is no scrim
   * and the map beside the docked sheet stays live.
   */
  locked?: boolean;
  /** The badge shown while locked (default "In progress"). */
  lockLabel?: string;
  /** Controlled: true shows only the peek bar and hands the map back to the player. */
  minimized?: boolean;
  onMinimizedChange?: (minimized: boolean) => void;
  /**
   * How far up the stage a phone sheet may rise. `standard` stops at 88% so the map stays
   * readable above it; `tall` rises to just under the HUD, for a sheet whose body is one focused
   * task that should fit without scrolling. A sheet is only as tall as its content either way.
   */
  size?: PhaseSheetSize;
  /** The CTA stack pinned under the body; at most one primary (cyan) button. */
  dock?: ReactNode;
  children: ReactNode;
}

const MAX_HEIGHT_CLASS: Readonly<Record<PhaseSheetSize, string>> = {
  standard: 'max-h-[88%]',
  tall: 'max-h-[calc(100%-0.5rem)]',
};

const SHEET_CLASS = cn(
  'pointer-events-auto absolute inset-x-0 bottom-0 flex min-h-0 flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card shadow-[0_-12px_32px_hsl(var(--background)/0.7)]',
  // Desktop: docked to the right edge of the stage instead of rising from the bottom.
  'xl:inset-y-0 xl:right-0 xl:left-auto xl:max-h-none xl:rounded-none xl:border-t-0 xl:border-l',
  SHEET_WIDTH_CLASS
);

function SheetHeader({
  title,
  caption,
  locked,
  lockLabel = 'In progress',
  onMinimize,
}: Pick<PhaseSheetProps, 'title' | 'caption' | 'locked' | 'lockLabel'> & {
  onMinimize: () => void;
}) {
  return (
    <header className="flex min-h-[44px] shrink-0 items-center justify-between gap-2 border-b border-border px-3 pt-1">
      <div className="min-w-0">
        <h2 className="truncate text-body font-semibold text-foreground">{title}</h2>
        {caption ? <p className="truncate text-label text-muted-foreground">{caption}</p> : null}
      </div>
      {locked ? (
        <StatusBadge tone="caution" compact icon={<Lock />}>
          {lockLabel}
        </StatusBadge>
      ) : (
        <ActionButton
          variant="ghost"
          iconOnly
          aria-label={`Minimize ${title}`}
          onClick={onMinimize}
        >
          <ChevronDown className="h-5 w-5" />
        </ActionButton>
      )}
    </header>
  );
}

function PeekBar({ title, onRestore }: { title: string; onRestore: () => void }) {
  return (
    <div
      data-testid="phase-sheet-peek"
      className="pointer-events-auto absolute inset-x-0 bottom-0 border-t border-border bg-card p-2 xl:inset-x-auto xl:right-2 xl:bottom-2 xl:w-72 xl:rounded-xl xl:border"
    >
      <ActionButton
        variant="secondary"
        className="w-full justify-between"
        aria-label={`Open ${title}`}
        onClick={onRestore}
      >
        <span className="truncate">{title}</span>
        <ChevronUp className="h-4 w-4 shrink-0" />
      </ActionButton>
    </div>
  );
}

/**
 * PhaseSheet — the contextual sheet of a game phase (Spaceport, orbit, mining, pirate loss), laid
 * over the live Star Map: a bottom sheet on phones and a docked column on the desktop stage. The
 * map stays mounted beneath it. A dismissible sheet minimizes to a peek bar (the phase itself is
 * unchanged, so the player can plot a course and come back); a `locked` sheet has no way out
 * until the loop resolves, and on a phone its scrim swallows gestures so they never bleed into
 * the map.
 */
export function PhaseSheet({
  title,
  caption,
  locked = false,
  lockLabel,
  minimized = false,
  onMinimizedChange,
  size = 'standard',
  dock,
  children,
}: PhaseSheetProps) {
  const setMinimized = (next: boolean) => onMinimizedChange?.(next);
  if (minimized && !locked) {
    return (
      <div data-testid="phase-sheet-layer" className="pointer-events-none absolute inset-0 z-20">
        <PeekBar title={title} onRestore={() => setMinimized(false)} />
      </div>
    );
  }
  return (
    <div data-testid="phase-sheet-layer" className="pointer-events-none absolute inset-0 z-20">
      <div
        data-testid="phase-sheet-scrim"
        aria-hidden="true"
        onClick={() => {
          if (!locked) setMinimized(true);
        }}
        className="pointer-events-auto absolute inset-0 touch-none bg-black/45 xl:hidden"
      />
      <section
        data-testid="phase-sheet"
        data-locked={locked || undefined}
        data-size={size}
        aria-label={title}
        className={cn(SHEET_CLASS, MAX_HEIGHT_CLASS[size])}
      >
        <SheetHeader
          title={title}
          caption={caption}
          locked={locked}
          lockLabel={lockLabel}
          onMinimize={() => setMinimized(true)}
        />
        <ScrollRegion
          data-testid="phase-sheet-body"
          aria-label={`${title} details`}
          className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain"
        >
          {children}
        </ScrollRegion>
        {dock ? (
          <div
            data-testid="screen-action-dock"
            className="flex shrink-0 flex-col gap-1 border-t border-border bg-card p-2 pt-1 [&_button]:min-h-[48px]"
          >
            <DockSettleScope>{dock}</DockSettleScope>
          </div>
        ) : null}
      </section>
    </div>
  );
}
