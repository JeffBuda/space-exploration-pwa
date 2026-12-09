import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRAME_SOURCE_OVERRIDE, browserFrameSource } from './frameSource';

afterEach(() => {
  Reflect.deleteProperty(globalThis, FRAME_SOURCE_OVERRIDE);
  vi.unstubAllGlobals();
});

describe('browserFrameSource', () => {
  it('delivers animation frames until unsubscribed', () => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      queue.push(callback)
    );
    const cancel = vi.fn();
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const onFrame = vi.fn();
    const stop = browserFrameSource.subscribe(onFrame);
    queue.shift()?.(16);
    queue.shift()?.(32);
    expect(onFrame.mock.calls).toEqual([[16], [32]]);
    stop();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('uses the frames a test injected instead of requestAnimationFrame', () => {
    const raf = vi.fn();
    vi.stubGlobal('requestAnimationFrame', raf);
    const stop = vi.fn();
    const subscribe = vi.fn(() => stop);
    Reflect.set(globalThis, FRAME_SOURCE_OVERRIDE, { subscribe });
    const onFrame = vi.fn();
    const unsubscribe = browserFrameSource.subscribe(onFrame);
    expect(subscribe).toHaveBeenCalledWith(onFrame);
    expect(raf).not.toHaveBeenCalled();
    unsubscribe();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('ignores an override that is not a frame source', () => {
    const raf = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    Reflect.set(globalThis, FRAME_SOURCE_OVERRIDE, { subscribe: 'nope' });
    browserFrameSource.subscribe(vi.fn());
    expect(raf).toHaveBeenCalledOnce();
  });
});
