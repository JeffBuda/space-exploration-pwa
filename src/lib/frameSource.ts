/** Where animation frames come from; tests pass their own so the runner needs no real clock. */
export interface FrameSource {
  /** Calls `onFrame(nowMs)` every frame until the returned function is called. */
  readonly subscribe: (onFrame: (nowMs: number) => void) => () => void;
}

export const browserFrameSource: FrameSource = {
  subscribe: (onFrame) => {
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
