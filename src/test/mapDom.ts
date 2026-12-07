import { vi } from 'vitest';

/** Vitest-only helpers for reading projected Star Map geometry back out of the DOM. */

const TRANSLATE = /translate\(\s*([-\d.e+]+)[ ,]+\s*([-\d.e+]+)\s*\)/;
const SCALE = /scale\(\s*([-\d.e+]+)\s*\)/;

/** The `translate(x, y)` of an SVG element's transform attribute. */
export function translateOf(el: Element): { x: number; y: number } {
  const match = TRANSLATE.exec(el.getAttribute('transform') ?? '');
  if (!match) throw new Error(`no translate() on ${el.getAttribute('transform')}`);
  return { x: Number(match[1]), y: Number(match[2]) };
}

/** The `scale(k)` of an SVG element's transform attribute, or null when it has none. */
export function scaleOf(el: Element): number | null {
  const match = SCALE.exec(el.getAttribute('transform') ?? '');
  return match ? Number(match[1]) : null;
}

/**
 * jsdom has no PointerEvent or pointer capture: a MouseEvent carrying `pointerId` is enough for
 * the viewport hook, and capture is a no-op. Call from `beforeEach`; pair with `vi.unstubAllGlobals`.
 */
export function stubPointerEvents(): void {
  class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  vi.stubGlobal('PointerEvent', TestPointerEvent);
  Element.prototype.setPointerCapture = () => {};
}
