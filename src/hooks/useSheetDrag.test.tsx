import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useSheetDrag } from './useSheetDrag';
import type { SelectionDetent } from '@/lib/sheetDetent';

function pointer(y: number, pointerId = 1): ReactPointerEvent<HTMLElement> {
  const currentTarget = document.createElement('button');
  return { clientY: y, pointerId, currentTarget } as unknown as ReactPointerEvent<HTMLElement>;
}

function setup(detent: SelectionDetent) {
  const onDetentChange = vi.fn();
  const onClose = vi.fn();
  const hook = renderHook(() => useSheetDrag({ detent, onDetentChange, onClose }));
  return { ...hook, onDetentChange, onClose };
}

function drag(result: ReturnType<typeof setup>['result'], from: number, to: number) {
  result.current.handlers.onPointerDown(pointer(from));
  result.current.handlers.onPointerUp(pointer(to));
}

describe('useSheetDrag', () => {
  it('opens a peeking sheet on a drag up', () => {
    const { result, onDetentChange, onClose } = setup('peek');
    drag(result, 300, 200);
    expect(onDetentChange).toHaveBeenCalledWith('expanded');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('folds an expanded sheet on a drag down', () => {
    const { result, onDetentChange } = setup('expanded');
    drag(result, 200, 300);
    expect(onDetentChange).toHaveBeenCalledWith('peek');
  });

  it('closes a peeking sheet on a drag down', () => {
    const { result, onDetentChange, onClose } = setup('peek');
    drag(result, 200, 300);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onDetentChange).not.toHaveBeenCalled();
  });

  it('treats a short movement as a tap and lets its click through', () => {
    const { result, onDetentChange, onClose } = setup('peek');
    drag(result, 200, 205);
    expect(onDetentChange).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(result.current.consumeDrag()).toBe(false);
  });

  it('reports a real drag once so the click that ends it is swallowed', () => {
    const { result } = setup('peek');
    drag(result, 300, 200);
    expect(result.current.consumeDrag()).toBe(true);
    expect(result.current.consumeDrag()).toBe(false);
  });

  it('forgets a cancelled gesture and a different pointer', () => {
    const { result, onDetentChange } = setup('peek');
    result.current.handlers.onPointerDown(pointer(300));
    result.current.handlers.onPointerCancel();
    result.current.handlers.onPointerUp(pointer(100));
    result.current.handlers.onPointerDown(pointer(300, 1));
    result.current.handlers.onPointerUp(pointer(100, 2));
    expect(onDetentChange).not.toHaveBeenCalled();
  });
});
