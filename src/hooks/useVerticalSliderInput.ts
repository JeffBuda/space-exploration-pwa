import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import {
  fractionAtPointer,
  valueAfterKey,
  valueAtFraction,
  type SliderRange,
} from '@/lib/sliderMath';

export interface VerticalSliderInputOptions extends SliderRange {
  value: number;
  disabled: boolean;
  onChange: (next: number) => void;
  /** Distance from each end of the track that the thumb's centre cannot pass (half the thumb), px. */
  thumbInset: number;
}

type SliderPointerEvent = PointerEvent<HTMLElement>;

/**
 * Pointer and keyboard input of a vertical slider: a press or drag anywhere on the track moves the
 * thumb under the finger (continuous), and the keys move it by `step`. It reports a value only when
 * it changes.
 */
export function useVerticalSliderInput(options: VerticalSliderInputOptions) {
  const { value, min, max, step, disabled, onChange, thumbInset } = options;
  const dragging = useRef(false);
  const emit = (next: number) => {
    if (next !== value) onChange(next);
  };
  const dragTo = (event: SliderPointerEvent) => {
    const track = event.currentTarget.getBoundingClientRect();
    emit(valueAtFraction(fractionAtPointer(event.clientY, track, thumbInset), min, max));
  };
  const release = () => {
    dragging.current = false;
  };
  return {
    onPointerDown: (event: SliderPointerEvent) => {
      if (disabled) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragging.current = true;
      dragTo(event);
    },
    onPointerMove: (event: SliderPointerEvent) => {
      if (dragging.current) dragTo(event);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      const next = valueAfterKey(event.key, value, { min, max, step });
      if (next === null) return;
      event.preventDefault();
      emit(next);
    },
  };
}
