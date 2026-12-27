import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { stubPointerEvents } from '@/test/mapDom';
import { DETENT_DRAG_THRESHOLD_PX } from '@/lib/sheetDetent';
import { useSheetDrag } from './useSheetDrag';

beforeEach(stubPointerEvents);
afterEach(() => {
  vi.unstubAllGlobals();
});

function Harness({ onDragEnd }: { onDragEnd: (deltaY: number) => void }) {
  const { dragProps, consumeDrag } = useSheetDrag(onDragEnd);
  return (
    <button
      type="button"
      data-testid="zone"
      {...dragProps}
      onClick={() => {
        document.title = consumeDrag() ? 'drag' : 'tap';
      }}
    />
  );
}

function setup() {
  const onDragEnd = vi.fn();
  render(<Harness onDragEnd={onDragEnd} />);
  return { onDragEnd, zone: screen.getByTestId('zone') };
}

const FAR = DETENT_DRAG_THRESHOLD_PX;

describe('useSheetDrag', () => {
  it('reports the vertical travel of a drag once the pointer lifts', () => {
    const { zone, onDragEnd } = setup();
    fireEvent.pointerDown(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientY: 100 + FAR });
    expect(onDragEnd).not.toHaveBeenCalled();
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 100 + FAR + 8 });
    expect(onDragEnd).toHaveBeenCalledWith(FAR + 8);
  });

  it('reports nothing for a tap or a move shorter than the threshold', () => {
    const { zone, onDragEnd } = setup();
    fireEvent.pointerDown(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerDown(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientY: 100 + FAR - 1 });
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 100 + FAR - 1 });
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('marks the click that follows a drag so it can be ignored, once', () => {
    const { zone } = setup();
    fireEvent.pointerDown(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientY: 100 - FAR });
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 100 - FAR });
    fireEvent.click(zone);
    expect(document.title).toBe('drag');
    fireEvent.click(zone);
    expect(document.title).toBe('tap');
  });

  it('ignores another finger and a cancelled gesture', () => {
    const { zone, onDragEnd } = setup();
    fireEvent.pointerDown(zone, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(zone, { pointerId: 2, clientY: 100 + FAR * 2 });
    fireEvent.pointerUp(zone, { pointerId: 2, clientY: 100 + FAR * 2 });
    fireEvent.pointerCancel(zone, { pointerId: 1 });
    fireEvent.pointerMove(zone, { pointerId: 1, clientY: 100 + FAR * 2 });
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 100 + FAR * 2 });
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('ignores a pointer that moves without having pressed', () => {
    const { zone, onDragEnd } = setup();
    fireEvent.pointerMove(zone, { pointerId: 1, clientY: 300 });
    fireEvent.pointerUp(zone, { pointerId: 1, clientY: 300 });
    expect(onDragEnd).not.toHaveBeenCalled();
  });
});
