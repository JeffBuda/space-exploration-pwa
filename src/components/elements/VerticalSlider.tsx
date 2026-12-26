import type { CSSProperties, ReactNode } from 'react';
import { useVerticalSliderInput } from '@/hooks/useVerticalSliderInput';
import { fractionOf, valueAtFraction } from '@/lib/sliderMath';
import { cn } from '@/lib/utils';

/** Height of the thumb, px. The whole track width is the touch target; the thumb is only its mark. */
const THUMB_PX = 28;
const THUMB_INSET_PX = THUMB_PX / 2;

export interface VerticalSliderProps {
  /** Accessible name. */
  label: string;
  value: number;
  /** Value at the bottom of the track. */
  min: number;
  /** Value at the top of the track. */
  max: number;
  /** One arrow press; Page Up / Page Down move ten. Dragging is continuous. */
  step: number;
  onChange: (next: number) => void;
  /** The value as a reader would say it ("2.5x"): spoken by assistive tech and printed on the thumb. */
  valueText?: string;
  disabled?: boolean;
  className?: string;
}

/** The thumb rides the track between its inset ends; `fraction` is how far up it is. */
function thumbStyle(fraction: number): CSSProperties {
  return { top: `calc(${1 - fraction} * (100% - ${THUMB_PX}px))` };
}

function fillStyle(fraction: number): CSSProperties {
  return { height: `calc(${fraction} * (100% - ${THUMB_PX}px) + ${THUMB_INSET_PX}px)` };
}

function SliderRail({ fraction }: { fraction: number }): ReactNode {
  return (
    <>
      <span
        aria-hidden
        className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-muted"
      />
      <span
        aria-hidden
        style={fillStyle(fraction)}
        className="absolute bottom-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-primary/60"
      />
    </>
  );
}

/**
 * VerticalSlider — a slider that stands upright and fills the height it is given: the top is `max`,
 * the bottom is `min`. It is as wide as its parent, so in a 44px column the whole column is the
 * touch target. Press or drag anywhere on it, or use the arrow, Page and Home / End keys.
 */
export function VerticalSlider(props: VerticalSliderProps) {
  const { label, value, min, max, valueText, disabled = false, className } = props;
  const input = useVerticalSliderInput({ ...props, disabled, thumbInset: THUMB_INSET_PX });
  const fraction = fractionOf(value, min, max);
  const shown = valueAtFraction(fraction, min, max);
  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={shown}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      className={cn(
        'relative min-h-0 w-full flex-1 cursor-pointer touch-none rounded-md select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
      {...input}
    >
      <SliderRail fraction={fraction} />
      <span
        style={thumbStyle(fraction)}
        className="absolute inset-x-0 flex h-7 items-center justify-end rounded-full border border-primary/70 bg-secondary font-mono text-label whitespace-nowrap text-foreground tabular-nums"
      >
        <span className="min-w-full shrink-0 text-center">{valueText}</span>
      </span>
    </div>
  );
}
