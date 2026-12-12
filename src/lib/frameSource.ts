/** Where animation frames come from; tests pass their own so the runner needs no real clock. */
export interface FrameSource {
  /** Calls `onFrame(nowMs)` every frame until the returned function is called. */
  readonly subscribe: (onFrame: (nowMs: number) => void) => () => void;
}

/**
 * The property of `window` a browser test sets, before the app loads, to supply its own frames
 * (a held clock, say) instead of patching `requestAnimationFrame`. Production never sets it.
 */
export const FRAME_SOURCE_OVERRIDE = '__frameSourceOverride';

function isFrameSource(value: unknown): value is FrameSource {
  return (
    typeof value === 'object' &&
    value !== null &&
    'subscribe' in value &&
    typeof value.subscribe === 'function'
  );
}

function override(): FrameSource | null {
  const candidate: unknown = Reflect.get(globalThis, FRAME_SOURCE_OVERRIDE);
  return isFrameSource(candidate) ? candidate : null;
}

export const browserFrameSource: FrameSource = {
  subscribe: (onFrame) => {
    const injected = override();
    if (injected) return injected.subscribe(onFrame);
    let handle = 0;
    const tick = (nowMs: number) => {
      onFrame(nowMs);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(handle);
    };
  },
};
