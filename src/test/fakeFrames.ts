import type { FrameSource } from '@/lib/frameSource';

/** A frame source the test drives by hand: `emit(nowMs)` delivers one animation frame. */
export function createFakeFrames(): FrameSource & { emit: (nowMs: number) => void } {
  const listeners = new Set<(nowMs: number) => void>();
  return {
    subscribe: (onFrame) => {
      listeners.add(onFrame);
      return () => {
        listeners.delete(onFrame);
      };
    },
    emit: (nowMs) => {
      listeners.forEach((listener) => {
        listener(nowMs);
      });
    },
  };
}
