import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useMapTapHandlers, type MapTapHandlersOptions } from './useMapTapHandlers';

function setup(over: Partial<MapTapHandlersOptions> = {}) {
  const options = {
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

const pointerUpOn = (target: EventTarget) =>
  ({ target }) as unknown as ReactPointerEvent<HTMLDivElement>;

describe('useMapTapHandlers: a star', () => {
  it('selects it and does nothing else on a phone', () => {
    const onRevealNode = vi.fn();
    const { options, handlers } = setup({ onRevealNode });
    handlers.handleNodeTap('aaa');
    expect(options.onNodeTap).toHaveBeenCalledWith('aaa');
    expect(options.focusSystem).not.toHaveBeenCalled();
    expect(onRevealNode).toHaveBeenCalledWith('aaa');
  });

  it('frames the ship’s own system and selects it, without charting or revealing', () => {
    const onChartNode = vi.fn();
    const onRevealNode = vi.fn();
    const { options, handlers } = setup({ frameSystemId: 'sol', onChartNode, onRevealNode });
    handlers.handleNodeTap('sol');
    expect(options.onNodeTap).toHaveBeenCalledWith('sol');
    expect(options.focusSystem).toHaveBeenCalledWith('sol');
    expect(onChartNode).not.toHaveBeenCalled();
    expect(onRevealNode).not.toHaveBeenCalled();
  });

  it('charts a click on desktop as well as selecting', () => {
    const onChartNode = vi.fn();
    const { options, handlers } = setup({ frameSystemId: 'sol', onChartNode });
    handlers.handleNodeTap('aaa');
    expect(options.onNodeTap).toHaveBeenCalledWith('aaa');
    expect(onChartNode).toHaveBeenCalledWith('aaa');
    expect(options.focusSystem).not.toHaveBeenCalled();
  });

  it('ignores a pan gesture', () => {
    const onChartNode = vi.fn();
    const { options, handlers } = setup({ shouldIgnoreTap: () => true, onChartNode });
    handlers.handleNodeTap('aaa');
    handlers.handleBodyTap('sol', 'terra');
    handlers.handlePortTap('sol');
    expect(options.onNodeTap).not.toHaveBeenCalled();
    expect(options.onBodyTap).not.toHaveBeenCalled();
    expect(options.onPortTap).not.toHaveBeenCalled();
    expect(onChartNode).not.toHaveBeenCalled();
  });
});

describe('useMapTapHandlers: bodies, ports and empty space', () => {
  it('passes a body and a port tap on', () => {
    const { options, handlers } = setup();
    handlers.handleBodyTap('sol', 'terra');
    handlers.handlePortTap('sol');
    expect(options.onBodyTap).toHaveBeenCalledWith('sol', 'terra');
    expect(options.onPortTap).toHaveBeenCalledWith('sol');
  });

  it('a pointer up on empty space is a background tap and ends the gesture', () => {
    const { options, handlers } = setup();
    const empty = document.createElement('div');
    handlers.handleViewportPointerUp(pointerUpOn(empty));
    expect(options.handlePointerUp).toHaveBeenCalledTimes(1);
    expect(options.onBackgroundTap).toHaveBeenCalledTimes(1);
  });

  it('a pointer up on a star or control is not a background tap', () => {
    const { options, handlers } = setup();
    const star = document.createElement('div');
    star.setAttribute('role', 'button');
    const glyph = document.createElement('span');
    star.append(glyph);
    handlers.handleViewportPointerUp(pointerUpOn(glyph));
    expect(options.onBackgroundTap).not.toHaveBeenCalled();
  });

  it('a pointer up that ended a pan is not a background tap', () => {
    const { options, handlers } = setup({ shouldIgnoreTap: () => true });
    handlers.handleViewportPointerUp(pointerUpOn(document.createElement('div')));
    expect(options.handlePointerUp).toHaveBeenCalledTimes(1);
    expect(options.onBackgroundTap).not.toHaveBeenCalled();
  });
});
