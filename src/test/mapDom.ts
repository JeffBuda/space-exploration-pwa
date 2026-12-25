import { fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';

/** Vitest-only helpers for reading projected Star Map geometry back out of the DOM. */

/** Read a number starting at `i` (separators `,` and whitespace skipped first), or `null` when none is there. */
function readNumber(source: string, i: number): { value: number; next: number } | null {
  let j = skipSeparators(source, i);
  const start = j;
  while (j < source.length && /[-0-9.e+]/.test(source[j])) j++;
  if (start === j) return null;
  return { value: Number(source.slice(start, j)), next: j };
}

function skipSeparators(source: string, i: number): number {
  let j = i;
  while (j < source.length && (source[j] === ',' || /\s/.test(source[j]))) j++;
  return j;
}

/** The `translate(x, y)` of an SVG element's transform attribute. */
export function translateOf(el: Element): { x: number; y: number } {
  const attribute = el.getAttribute('transform');
  const transform = attribute ?? '';
  const at = transform.indexOf('translate(');
  if (at === -1) throw new Error(`no translate() on ${attribute}`);
  const x = readNumber(transform, at + 'translate('.length);
  if (!x) throw new Error(`no translate() on ${attribute}`);
  const y = readNumber(transform, x.next);
  if (!y) throw new Error(`no translate() on ${attribute}`);
  return { x: x.value, y: y.value };
}

/** The `scale(k)` of an SVG element's transform attribute, or null when it has none. */
export function scaleOf(el: Element): number | null {
  const attribute = el.getAttribute('transform');
  const transform = attribute ?? '';
  const at = transform.indexOf('scale(');
  if (at === -1) return null;
  const number = readNumber(transform, at + 'scale('.length);
  return number ? number.value : null;
}

/** Presses the ship-focus button only while it would re-centre: "the ship centred at the current zoom". */
export function recenterShip(): void {
  const button = screen.getByTestId('ship-focus-button');
  if (button.getAttribute('data-step') === 'recenter') fireEvent.click(button);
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
