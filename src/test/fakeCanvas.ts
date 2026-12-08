import { vi } from 'vitest';

/** A 2D context stub that accepts any call and any assignment, for jsdom (no real canvas). */
export function fakeContext(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = {};
  return new Proxy(store, {
    get: (target, key: string) => {
      if (!(key in target)) target[key] = vi.fn();
      return target[key];
    },
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

/** Make every canvas hand out `ctx`; returns a restore function. */
export function stubCanvasContext(ctx: CanvasRenderingContext2D = fakeContext()): () => void {
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);
  return () => spy.mockRestore();
}
