/**
 * Shared assertions for the per-component layout contracts (BT-7), run by
 * `storybook-contracts.spec.ts` against isolated stories at the phone viewport.
 * Each helper encodes one design-system rule (44px touch floor, token-derived
 * heights, text containment, centred labels, intentional truncation) so a failure
 * names the component rule that broke instead of a raw pixel diff. Helpers that
 * collect measurements return plain data; the `expect*` wrappers assert, so a
 * negative control can mutate the DOM and watch a contract reject.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export interface ContractBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface LabelledBox {
  readonly label: string;
  readonly box: ContractBox;
}

export interface ProgressFill {
  /** `aria-valuenow` of the progressbar (null when indeterminate). */
  readonly value: number | null;
  /** Visible fill width as a fraction of the track width, 0..1. */
  readonly fraction: number;
  /** Track height in px (the `h-2` token = 8px). */
  readonly trackHeight: number;
}

const TOLERANCE = 1;
export const TOUCH_TARGET_MIN = 44;

const right = (b: ContractBox): number => b.x + b.width;
const bottom = (b: ContractBox): number => b.y + b.height;

/** True when `inner` sits fully inside `outer` (up to the shared tolerance). */
export function boxContains(outer: ContractBox, inner: ContractBox): boolean {
  return (
    inner.x >= outer.x - TOLERANCE &&
    inner.y >= outer.y - TOLERANCE &&
    right(inner) <= right(outer) + TOLERANCE &&
    bottom(inner) <= bottom(outer) + TOLERANCE
  );
}

/** True when the two boxes share no area beyond tolerance — siblings must never collide. */
export function boxesOverlap(a: ContractBox, b: ContractBox): boolean {
  return !(
    right(a) <= b.x + TOLERANCE ||
    right(b) <= a.x + TOLERANCE ||
    bottom(a) <= b.y + TOLERANCE ||
    bottom(b) <= a.y + TOLERANCE
  );
}

export async function boxOf(locator: Locator, where: string): Promise<ContractBox> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${where}: element has no bounding box`);
  return box;
}

/** Every rendered element matching `selector`, with a human label for failure messages. */
export async function labelledBoxes(page: Page, selector: string): Promise<LabelledBox[]> {
  return page.evaluate((sel) => {
    const out: { label: string; box: { x: number; y: number; width: number; height: number } }[] =
      [];
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (rect.width < 1 || rect.height < 1) continue;
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.closest('[aria-hidden="true"], [inert]')) continue;
      const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 36);
      out.push({
        label,
        box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      });
    }
    return out;
  }, selector);
}

export interface TouchTargetOptions {
  readonly minHeight?: number;
  /** Also require the 44px width floor and a square box (icon-only controls). */
  readonly square?: boolean;
}

/** Every rendered match keeps the touch-target floor from its design token. */
export async function expectTouchTargets(
  page: Page,
  selector: string,
  where: string,
  options?: TouchTargetOptions
): Promise<void> {
  const minHeight = options?.minHeight ?? TOUCH_TARGET_MIN;
  const found = await labelledBoxes(page, selector);
  expect(found.length, `${where}: at least one rendered target`).toBeGreaterThan(0);
  for (const { label, box } of found) {
    expect(box.height, `${where}: "${label}" touch-target height`).toBeGreaterThanOrEqual(
      minHeight
    );
    if (options?.square) {
      expect(box.width, `${where}: "${label}" touch-target width`).toBeGreaterThanOrEqual(
        TOUCH_TARGET_MIN
      );
      expect(
        Math.abs(box.width - box.height),
        `${where}: "${label}" icon target stays square`
      ).toBeLessThanOrEqual(TOLERANCE);
    }
  }
}

/**
 * Why this element's text is clipped, or null when it fits. Text may clip only when
 * declared intentional (`data-ux-truncation="intentional"`, the BT-3 convention) and
 * the full value is carried by a `title`/`aria-label` on the element or a close
 * ancestor. Single-line (`nowrap`) text that spills its box is a defect either way —
 * buttons and tabs size to their labels, so a spill means the label outgrew the control.
 */
export async function clippedTextDetail(locator: Locator): Promise<string | null> {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el);
    const cutsX = /(hidden|clip)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const cutsY = /(hidden|clip)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const spillsX = style.whiteSpace === 'nowrap' && el.scrollWidth > el.clientWidth + 1;
    if (!cutsX && !cutsY && !spillsX) return null;
    const axis = cutsX || spillsX ? 'horizontally' : 'vertically';
    const named = el.closest('[title], [aria-label]');
    const fullValue =
      named?.getAttribute('title') ?? named?.getAttribute('aria-label') ?? el.getAttribute('title');
    if (el.getAttribute('data-ux-truncation') === 'intentional' && fullValue) return null;
    return `text is cut ${axis} (${el.scrollWidth}x${el.scrollHeight}px of content in a ${el.clientWidth}x${el.clientHeight}px box) with no intentional-truncation marker carrying the full value`;
  });
}

export async function expectTextFits(locator: Locator, where: string): Promise<void> {
  const detail = await clippedTextDetail(locator);
  expect(detail, `${where}: text fit`).toBeNull();
}

/** The visible text starts exactly one padding+border inset inside the box (token-derived). */
export async function expectTextInset(locator: Locator, where: string): Promise<void> {
  const gap = await locator.evaluate((el) => {
    const style = getComputedStyle(el);
    const child = el.querySelector(':scope > *');
    if (!child) return null;
    const own = el.getBoundingClientRect();
    const inner = child.getBoundingClientRect();
    const padL = Number.parseFloat(style.paddingLeft) || 0;
    const borderL = Number.parseFloat(style.borderLeftWidth) || 0;
    const padR = Number.parseFloat(style.paddingRight) || 0;
    const borderR = Number.parseFloat(style.borderRightWidth) || 0;
    return {
      left: inner.left - own.left - (padL + borderL),
      right: own.right - inner.right - (padR + borderR),
    };
  });
  expect(gap, `${where}: badge has a text child`).not.toBeNull();
  if (!gap) return;
  expect(
    Math.abs(gap.left),
    `${where}: text left inset = padding+border token`
  ).toBeLessThanOrEqual(2);
  expect(
    Math.abs(gap.right),
    `${where}: text right inset = padding+border token`
  ).toBeLessThanOrEqual(2);
}

/** A label/control group stays centred in its button: content centre vs box centre. */
export async function expectLabelCentred(locator: Locator, where: string): Promise<void> {
  const travelled = await locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const own = el.getBoundingClientRect();
    let left = Infinity;
    let rightEdge = -Infinity;
    let top = Infinity;
    let bottomEdge = -Infinity;
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width === 0 || rect.height === 0) continue;
      left = Math.min(left, rect.left);
      rightEdge = Math.max(rightEdge, rect.right);
      top = Math.min(top, rect.top);
      bottomEdge = Math.max(bottomEdge, rect.bottom);
    }
    if (!Number.isFinite(left)) return null;
    return {
      dx: (left + rightEdge) / 2 - (own.left + own.right) / 2,
      dy: (top + bottomEdge) / 2 - (own.top + own.bottom) / 2,
    };
  });
  expect(travelled, `${where}: button has rendered label content`).not.toBeNull();
  if (!travelled) return;
  expect(Math.abs(travelled.dx), `${where}: label horizontally centred`).toBeLessThanOrEqual(2);
  expect(Math.abs(travelled.dy), `${where}: label vertically centred`).toBeLessThanOrEqual(2);
}

/** Visible fill fraction per progressbar: indicator rect intersected with its track. */
export async function progressFills(page: Page): Promise<ProgressFill[]> {
  return page.evaluate(() => {
    const out: { value: number | null; fraction: number; trackHeight: number }[] = [];
    for (const track of Array.from(document.querySelectorAll('[role="progressbar"]'))) {
      const trackRect = track.getBoundingClientRect();
      const indicator = track.firstElementChild;
      let fraction = 0;
      if (indicator) {
        const r = indicator.getBoundingClientRect();
        const visible = Math.max(
          0,
          Math.min(r.right, trackRect.right) - Math.max(r.left, trackRect.left)
        );
        fraction = trackRect.width > 0 ? visible / trackRect.width : 0;
      }
      const raw = track.getAttribute('aria-valuenow');
      out.push({
        value: raw === null ? null : Number(raw),
        fraction,
        trackHeight: trackRect.height,
      });
    }
    return out;
  });
}

/** Target-zone strips (`data-testid="progress-zone"`) as fractions of their own track width. */
export async function progressZones(
  page: Page
): Promise<{ leftFraction: number; widthFraction: number }[]> {
  return page.evaluate(() => {
    const out: { leftFraction: number; widthFraction: number }[] = [];
    for (const zone of Array.from(document.querySelectorAll('[data-testid="progress-zone"]'))) {
      const parent = zone.parentElement;
      if (!parent) continue;
      const parentRect = parent.getBoundingClientRect();
      const rect = zone.getBoundingClientRect();
      if (parentRect.width === 0) continue;
      out.push({
        leftFraction: (rect.left - parentRect.left) / parentRect.width,
        widthFraction: rect.width / parentRect.width,
      });
    }
    return out;
  });
}

/** Inner sits fully inside outer on screen (containment contract). */
export async function expectContained(
  inner: Locator,
  outer: Locator,
  where: string
): Promise<void> {
  const [innerBox, outerBox] = await Promise.all([boxOf(inner, where), boxOf(outer, where)]);
  expect(
    boxContains(outerBox, innerBox),
    `${where}: inner box ${JSON.stringify(innerBox)} inside ${JSON.stringify(outerBox)}`
  ).toBe(true);
}

/** Two boxes share no screen area (no-overlap contract). */
export async function expectNoOverlap(a: Locator, b: Locator, where: string): Promise<void> {
  const [aBox, bBox] = await Promise.all([boxOf(a, where), boxOf(b, where)]);
  expect(boxesOverlap(aBox, bBox), `${where}: boxes must not overlap`).toBe(false);
}

/** The element's box lies fully inside the effective viewport (modal/sheet containment). */
export async function expectWithinViewport(
  page: Page,
  locator: Locator,
  where: string
): Promise<void> {
  const viewport = page.viewportSize();
  expect(viewport, `${where}: viewport size`).not.toBeNull();
  if (!viewport) return;
  const box = await boxOf(locator, where);
  expect(box.x, `${where}: left inside viewport`).toBeGreaterThanOrEqual(-TOLERANCE);
  expect(box.y, `${where}: top inside viewport`).toBeGreaterThanOrEqual(-TOLERANCE);
  expect(box.x + box.width, `${where}: right inside viewport`).toBeLessThanOrEqual(
    viewport.width + TOLERANCE
  );
  expect(box.y + box.height, `${where}: bottom inside viewport`).toBeLessThanOrEqual(
    viewport.height + TOLERANCE
  );
}
