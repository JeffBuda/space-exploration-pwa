import { describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';

/** jsdom has no PointerEvent, so clientX must be attached by hand. */
function pointerMove(el: Element, clientX: number) {
  const event = createEvent.pointerMove(el);
  Object.defineProperty(event, 'clientX', { value: clientX });
  fireEvent(el, event);
}
import { SPLIT_MAX_PERCENT, SPLIT_MIN_PERCENT } from '@/lib/desktopPrefs';
import { SplitDivider } from './SplitDivider';

function setup() {
  const containerRef = createRef<HTMLDivElement>();
  const onChange = vi.fn();
  const onReset = vi.fn();
  render(
    <div ref={containerRef}>
      <SplitDivider
        containerRef={containerRef}
        percent={58}
        onChange={onChange}
        onReset={onReset}
      />
    </div>
  );
  vi.spyOn(containerRef.current as HTMLElement, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    width: 1000,
  } as DOMRect);
  return { onChange, onReset, divider: screen.getByRole('separator') };
}

describe('SplitDivider', () => {
  it('reports clamped percentages while dragging and ignores moves otherwise', () => {
    const { onChange, divider } = setup();
    pointerMove(divider, 600);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(divider, { clientX: 580 });
    pointerMove(divider, 600);
    expect(onChange).toHaveBeenLastCalledWith(60);
    pointerMove(divider, 10);
    expect(onChange).toHaveBeenLastCalledWith(SPLIT_MIN_PERCENT);
    fireEvent.pointerUp(divider);
    onChange.mockClear();
    pointerMove(divider, 600);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(divider);
    fireEvent.pointerCancel(divider);
    pointerMove(divider, 600);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports keyboard resizing and double-click reset', () => {
    const { onChange, onReset, divider } = setup();
    fireEvent.keyDown(divider, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(56);
    fireEvent.keyDown(divider, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(60);
    fireEvent.keyDown(divider, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(SPLIT_MIN_PERCENT);
    fireEvent.keyDown(divider, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(SPLIT_MAX_PERCENT);
    onChange.mockClear();
    fireEvent.keyDown(divider, { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.doubleClick(divider);
    expect(onReset).toHaveBeenCalled();
  });
});
