import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useMapTapHandlers, type MapTapHandlersOptions } from './useMapTapHandlers';

function setup(over: Partial<MapTapHandlersOptions> = {}) {
  const options = {
    frameSystemId: 'sol',
    focusSystem: vi.fn(),
    shouldIgnoreTap: vi.fn(() => false),
    handlePointerUp: vi.fn(),
    onNodeTap: vi.fn(),
    onBodyTap: vi.fn(),
    onPortTap: vi.fn(),
    onBackgroundTap: vi.fn(),
    ...over,
  };
  const { result } = renderHook(() => useMapTapHandlers(options));
  return { options, handlers: result.current };
}

function pointerUpOn(target: Element): ReactPointerEvent<HTMLDivElement> {
  return { target } as unknown as ReactPointerEvent<HTMLDivElement>;
}

describe('useMapTapHandlers', () => {
  it('selects a star without framing it', () => {
    const { options, handlers } = setup();
    handlers.handleNodeTap('aaa');
    expect(options.onNodeTap).toHaveBeenCalledWith('aaa');
    expect(options.focusSystem).not.toHaveBeenCalled();
  });

  it('frames the ship’s own star and then selects it', () => {
    const { options, handlers } = setup();
    handlers.handleNodeTap('sol');
    expect(options.focusSystem).toHaveBeenCalledWith('sol');
    expect(options.onNodeTap).toHaveBeenCalledWith('sol');
  });

  it('frames nothing when no system is framed', () => {
    const { options, handlers } = setup({ frameSystemId: null });
    handlers.handleNodeTap('sol');
    expect(options.focusSystem).not.toHaveBeenCalled();
    expect(options.onNodeTap).toHaveBeenCalledWith('sol');
  });

  it('passes body and port taps on', () => {
    const { options, handlers } = setup();
    handlers.handleBodyTap('sol', 'terra');
    handlers.handlePortTap('sol');
    expect(options.onBodyTap).toHaveBeenCalledWith('sol', 'terra');
    expect(options.onPortTap).toHaveBeenCalledWith('sol');
  });

  it('ignores every tap that was really a pan', () => {
    const { options, handlers } = setup({ shouldIgnoreTap: vi.fn(() => true) });
    handlers.handleNodeTap('sol');
    handlers.handleBodyTap('sol', 'terra');
    handlers.handlePortTap('sol');
    handlers.handleViewportPointerUp(pointerUpOn(document.body));
    expect(options.onNodeTap).not.toHaveBeenCalled();
    expect(options.focusSystem).not.toHaveBeenCalled();
    expect(options.onBodyTap).not.toHaveBeenCalled();
    expect(options.onPortTap).not.toHaveBeenCalled();
    expect(options.onBackgroundTap).not.toHaveBeenCalled();
  });

  it('clears on empty space but not on a star or control', () => {
    const { options, handlers } = setup();
    const star = document.createElement('g');
    star.setAttribute('role', 'button');
    const inner = document.createElement('circle');
    star.append(inner);
    handlers.handleViewportPointerUp(pointerUpOn(inner));
    expect(options.onBackgroundTap).not.toHaveBeenCalled();
    handlers.handleViewportPointerUp(pointerUpOn(document.body));
    expect(options.onBackgroundTap).toHaveBeenCalledOnce();
    expect(options.handlePointerUp).toHaveBeenCalledTimes(2);
  });
});

describe('useMapTapHandlers revealing', () => {
  it('lifts a tapped star out from under the sheet, but not the framed system', () => {
    const revealNode = vi.fn();
    const { handlers } = setup({ revealNode });
    handlers.handleNodeTap('aaa');
    expect(revealNode).toHaveBeenCalledWith('aaa');
    handlers.handleNodeTap('sol');
    expect(revealNode).toHaveBeenCalledOnce();
  });
});
