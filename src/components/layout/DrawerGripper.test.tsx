import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { DrawerGripper } from './DrawerGripper';
import { DRAWER_MAX_PX, DRAWER_MIN_PX } from '@/lib/desktopPrefs';

type PointerType = 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel';

/** jsdom has no PointerEvent, so clientY / button must be attached by hand. */
function pointer(target: Element | Window, type: PointerType, clientY = 0, button = 0) {
  const event = createEvent[type](target);
  Object.defineProperty(event, 'clientY', { value: clientY });
  Object.defineProperty(event, 'button', { value: button });
  fireEvent(target, event);
}

afterEach(() => {
  document.body.removeAttribute('style');
});

function setup(heightPx = 280, maxPx = 500) {
  const onChange = vi.fn();
  const onReset = vi.fn();
  render(
    <DrawerGripper
      heightPx={heightPx}
      getMaxPx={() => maxPx}
      onChange={onChange}
      onReset={onReset}
      label="Resize panel"
    />
  );
  return { onChange, onReset, gripper: screen.getByRole('separator') };
}

describe('DrawerGripper', () => {
  it('is an accessible horizontal splitter exposing the current height', () => {
    const { gripper } = setup(300);
    expect(gripper).toHaveAttribute('aria-orientation', 'horizontal');
    expect(gripper).toHaveAttribute('aria-valuenow', '300');
    expect(gripper).toHaveAttribute('aria-valuemin', String(DRAWER_MIN_PX));
    expect(gripper).toHaveAttribute('aria-valuemax', String(DRAWER_MAX_PX));
    expect(gripper).toHaveClass('cursor-row-resize');
  });

  it('resizes while dragging: up grows, clamped to the available room', () => {
    const { gripper, onChange } = setup(280, 500);
    pointer(gripper, 'pointerDown', 600, 0);
    expect(gripper).toHaveAttribute('data-dragging', 'true');
    expect(document.body.style.userSelect).toBe('none');
    expect(document.body.style.cursor).toBe('row-resize');
    pointer(window, 'pointerMove', 540);
    expect(onChange).toHaveBeenLastCalledWith(340);
    pointer(window, 'pointerMove', 100);
    expect(onChange).toHaveBeenLastCalledWith(500);
    pointer(window, 'pointerMove', 900);
    expect(onChange).toHaveBeenLastCalledWith(DRAWER_MIN_PX);
  });

  it('stops listening and restores body styles on pointer up', () => {
    const { gripper, onChange } = setup();
    pointer(gripper, 'pointerDown', 600, 0);
    pointer(window, 'pointerUp');
    expect(gripper).toHaveAttribute('data-dragging', 'false');
    expect(document.body.style.userSelect).toBe('');
    expect(document.body.style.cursor).toBe('');
    onChange.mockClear();
    pointer(window, 'pointerMove', 300);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('also ends the drag on pointer cancel and ignores non-primary buttons', () => {
    const { gripper, onChange } = setup();
    pointer(gripper, 'pointerDown', 600, 2);
    pointer(window, 'pointerMove', 300);
    expect(onChange).not.toHaveBeenCalled();
    pointer(gripper, 'pointerDown', 600, 0);
    pointer(window, 'pointerCancel');
    expect(gripper).toHaveAttribute('data-dragging', 'false');
  });

  it('removes its window listeners and body styles when unmounted mid-drag', () => {
    const onChange = vi.fn();
    const { unmount } = render(
      <DrawerGripper
        heightPx={280}
        getMaxPx={() => 500}
        onChange={onChange}
        onReset={vi.fn()}
        label="Resize panel"
      />
    );
    pointer(screen.getByRole('separator'), 'pointerDown', 600, 0);
    unmount();
    expect(document.body.style.userSelect).toBe('');
    pointer(window, 'pointerMove', 300);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports the keyboard and double-click reset', () => {
    const { gripper, onChange, onReset } = setup(280, 500);
    fireEvent.keyDown(gripper, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(304);
    fireEvent.keyDown(gripper, { key: 'ArrowDown', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(208);
    fireEvent.keyDown(gripper, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(DRAWER_MIN_PX);
    fireEvent.keyDown(gripper, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(500);
    onChange.mockClear();
    fireEvent.keyDown(gripper, { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.doubleClick(gripper);
    expect(onReset).toHaveBeenCalled();
  });
});
