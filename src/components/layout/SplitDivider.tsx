import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import {
  SPLIT_MAX_PERCENT,
  SPLIT_MIN_PERCENT,
  SPLIT_STEP_PERCENT,
  splitPercentFromPointer,
} from '@/lib/desktopPrefs';
import { cn } from '@/lib/utils';

export interface SplitDividerProps {
  /** The element whose width the percentage is measured against. */
  containerRef: RefObject<HTMLElement | null>;
  percent: number;
  onChange: (percent: number) => void;
  onReset: () => void;
}

/** Keyboard resize: arrows nudge, Home/End jump to the clamps. Returns null for other keys. */
function keyToPercent(key: string, percent: number): number | null {
  if (key === 'ArrowLeft') return percent - SPLIT_STEP_PERCENT;
  if (key === 'ArrowRight') return percent + SPLIT_STEP_PERCENT;
  if (key === 'Home') return SPLIT_MIN_PERCENT;
  if (key === 'End') return SPLIT_MAX_PERCENT;
  return null;
}

/**
 * SplitDivider — vertical drag handle between the stage and the Log/StarBot side pane.
 * Pointer capture keeps the drag alive over the canvas; double-click resets.
 */
export function SplitDivider({ containerRef, percent, onChange, onReset }: SplitDividerProps) {
  const dragging = useRef(false);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!dragging.current || !rect) return;
    onChange(splitPercentFromPointer(e.clientX, rect.left, rect.width));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyToPercent(e.key, percent);
    if (next === null) return;
    e.preventDefault();
    onChange(next);
  };
  return (
    // WAI-ARIA window splitter: a focusable separator is interactive, which jsx-a11y does not model.
    /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize stage and side panes"
      aria-valuemin={SPLIT_MIN_PERCENT}
      aria-valuemax={SPLIT_MAX_PERCENT}
      aria-valuenow={percent}
      tabIndex={0}
      data-testid="split-divider"
      title="Drag to resize · double-click to reset"
      className={cn(
        'group relative z-10 w-1.5 shrink-0 cursor-col-resize touch-none bg-border',
        'hover:bg-primary/60 focus-visible:bg-primary focus-visible:outline-hidden'
      )}
      onPointerDown={(e) => {
        dragging.current = true;
        // Stops WebKit starting a text selection that would swallow the remaining move events.
        e.preventDefault();
        // jsdom (unit tests) has no pointer-capture API.
        if ('setPointerCapture' in e.currentTarget) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
