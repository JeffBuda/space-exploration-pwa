import type { KeyboardEvent } from 'react';
import { useGripperDrag } from '@/hooks/useGripperDrag';
import {
  clampDrawerHeight,
  DRAWER_MAX_PX,
  DRAWER_MIN_PX,
  DRAWER_STEP_PX,
} from '@/lib/desktopPrefs';
import { cn } from '@/lib/utils';

export interface DrawerGripperProps {
  heightPx: number;
  /** Room the console may grow into right now (px). */
  getMaxPx: () => number;
  onChange: (heightPx: number) => void;
  onReset: () => void;
  /** Accessible name; says which pane the gripper resizes. */
  label: string;
}

/** Keyboard resize: Up grows, Down shrinks (Shift = 3 steps), Home/End jump to the clamps. */
function keyToHeight(e: KeyboardEvent, heightPx: number, maxPx: number): number | null {
  const step = DRAWER_STEP_PX * (e.shiftKey ? 3 : 1);
  if (e.key === 'ArrowUp') return heightPx + step;
  if (e.key === 'ArrowDown') return heightPx - step;
  if (e.key === 'Home') return DRAWER_MIN_PX;
  if (e.key === 'End') return maxPx;
  return null;
}

/**
 * DrawerGripper — horizontal splitter on the top edge of a docked pane. Drag it (or use
 * the arrow keys) to set the pane height; double-click resets it. The pill lights up on
 * hover, focus and while dragging.
 */
export function DrawerGripper({
  heightPx,
  getMaxPx,
  onChange,
  onReset,
  label,
}: DrawerGripperProps) {
  const { dragging, onPointerDown } = useGripperDrag({ heightPx, getMaxPx, onChange });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyToHeight(e, heightPx, getMaxPx());
    if (next === null) return;
    e.preventDefault();
    onChange(clampDrawerHeight(next, getMaxPx()));
  };
  return (
    // WAI-ARIA window splitter: a focusable separator is interactive, which jsx-a11y does not model.
    /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuemin={DRAWER_MIN_PX}
      aria-valuemax={DRAWER_MAX_PX}
      aria-valuenow={heightPx}
      tabIndex={0}
      data-testid="drawer-gripper"
      data-dragging={dragging}
      title="Drag to resize · double-click to reset"
      className={cn(
        'group relative z-10 flex h-2 shrink-0 cursor-row-resize touch-none items-center justify-center bg-border/40 select-none',
        // Taller invisible hit area so the 8px bar is easy to grab.
        'before:absolute before:inset-x-0 before:-top-1 before:-bottom-1 before:content-[""]',
        'hover:bg-primary/15 focus-visible:bg-primary/20 focus-visible:outline-hidden data-[dragging=true]:bg-primary/20'
      )}
      onPointerDown={onPointerDown}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    >
      <span
        aria-hidden="true"
        className="h-[3px] w-10 rounded-full bg-muted-foreground/50 transition-colors group-hover:bg-primary group-focus-visible:bg-primary group-data-[dragging=true]:bg-primary"
      />
    </div>
  );
}
