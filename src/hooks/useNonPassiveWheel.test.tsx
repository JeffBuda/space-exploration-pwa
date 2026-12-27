import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useNonPassiveWheel } from './useNonPassiveWheel';

function Surface({ onWheel }: { onWheel: (event: WheelEvent) => void }) {
  const targetRef = useRef<HTMLDivElement>(null);
  const ref = useNonPassiveWheel(targetRef, onWheel);
  return <div ref={ref} data-testid="surface" />;
}

describe('useNonPassiveWheel', () => {
  it('registers the wheel listener as non-passive so preventDefault takes effect', () => {
    const add = vi.spyOn(HTMLElement.prototype, 'addEventListener');
    render(<Surface onWheel={(event) => event.preventDefault()} />);
    expect(add).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false });
    add.mockRestore();
  });

  it('lets the handler cancel the wheel event', () => {
    const onWheel = vi.fn((event: WheelEvent) => {
      event.preventDefault();
    });
    render(<Surface onWheel={onWheel} />);
    const notCancelled = fireEvent.wheel(screen.getByTestId('surface'), { deltaY: -100 });
    expect(onWheel).toHaveBeenCalledOnce();
    expect(notCancelled).toBe(false);
  });

  it('stops listening once the element unmounts', () => {
    const onWheel = vi.fn();
    const { unmount } = render(<Surface onWheel={onWheel} />);
    const surface = screen.getByTestId('surface');
    unmount();
    fireEvent.wheel(surface, { deltaY: 100 });
    expect(onWheel).not.toHaveBeenCalled();
  });

  it('follows a changed handler instead of keeping the stale one', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Surface onWheel={first} />);
    rerender(<Surface onWheel={second} />);
    fireEvent.wheel(screen.getByTestId('surface'), { deltaY: 100 });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
