/**
 * Real-browser layout audit: catches the bug classes that jsdom, `toBeVisible()`
 * and `dispatchEvent('click')` all miss — controls clipped by an `overflow:hidden`
 * ancestor, controls painted underneath another element, and controls pushed
 * outside the viewport.
 *
 * Why the older checks did not catch them:
 *  - `toBeVisible()` only checks the element has a box and is not `visibility:hidden`;
 *    a button inside a 52px-tall `overflow:hidden` drawer still "is visible".
 *  - `dispatchEvent('click')` (the UAT `tap` helper) skips hit-testing entirely, so a
 *    button covered by another element still "works".
 *  - Playwright's own `click()` does hit-test, but the contract specs forced clicks.
 *
 * The audit instead asks the browser the user's questions: "can I see all of this
 * control?" (clip rect ∩ viewport) and "if I tap its centre, do I hit it?"
 * (`elementFromPoint`). Controls scrolled out of a genuinely scrollable container are
 * legitimate and are NOT violations; use `expectVisibleWithoutScrolling` for CTAs that
 * must never need a scroll to find.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export interface LayoutViolation {
  readonly rule: 'clipped' | 'obscured' | 'outside-viewport';
  readonly element: string;
  readonly detail: string;
}

/**
 * Everything a finger can hit, plus headings and BT-3 `data-ux-critical` content
 * (titles, labels, readouts, status/error text) that must never be cut off.
 * `data-ux-truncated` on a critical element models intentional ellipsis: the full
 * value must still be available in the DOM text or an accessible name.
 */
const AUDIT_SELECTOR =
  'button, a[href], input:not([type="hidden"]), select, textarea, ' +
  '[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], ' +
  '[role="menuitem"], [role="progressbar"], h1, h2, h3, [data-ux-critical]';

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function collectViolations(selector: string): LayoutViolation[] {
  const TOLERANCE = 1;
  const violations: LayoutViolation[] = [];
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };

  const describe = (el: Element): string => {
    const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 36);

    return `<${el.tagName.toLowerCase()}${el.hasAttribute('data-testid') ? ` data-testid=${el.getAttribute('data-testid')}` : ''}> "${label}"${el.hasAttribute('data-ux-critical') ? ' [ux-critical]' : ''}`;
  };
  const isRendered = (el: Element, rect: DOMRect): boolean => {
    const style = getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      el.closest('[aria-hidden="true"], [inert]') === null
    );
  };

  interface Clip {
    rect: Box;
    scrollableX: boolean;
    scrollableY: boolean;
    owner: Element;
  }

  /** Every ancestor that clips this element, tightest first. */
  const clipsFor = (el: Element): Clip[] => {
    const clips: Clip[] = [];
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const r = node.getBoundingClientRect();
      const scrollableX =
        /(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + TOLERANCE;
      const scrollableY =
        /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + TOLERANCE;
      clips.push({ rect: r, scrollableX, scrollableY, owner: node });
    }
    return clips;
  };

  const sees = (point: Element | null, target: Element): boolean =>
    point !== null && (target.contains(point) || point.contains(target));
  /** A sticky/fixed bar (e.g. pinned Engage warp/Clear) legitimately overlays content that can scroll clear of it. */
  const isPinnedOverlay = (point: Element | null): boolean => {
    for (let node = point; node; node = node.parentElement)
      if (['sticky', 'fixed'].includes(getComputedStyle(node).position)) return true;
    return false;
  };

  interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  /** True when `inner` pokes out of `outer` by more than the tolerance, per axis. */
  const exceedsX = (inner: Box, outer: Box): boolean =>
    inner.left < outer.left - TOLERANCE || inner.right > outer.right + TOLERANCE;
  const exceedsY = (inner: Box, outer: Box): boolean =>
    inner.top < outer.top - TOLERANCE || inner.bottom > outer.bottom + TOLERANCE;
  const intersect = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });

  /**
   * One clipping ancestor vs. the part still shown: scrollable axes clamp `shown` to the
   * clip (scrolling can bring that part into view), a cut on a non-scrollable axis is a clip.
   */
  const applyClip = (shown: Box, clip: Clip) => {
    const cutX = exceedsX(shown, clip.rect);
    const cutY = exceedsY(shown, clip.rect);
    const clampX = cutX && clip.scrollableX;
    const clampY = cutY && clip.scrollableY;
    // Field-by-field: spreading a DOMRect yields {} (its fields are not own-enumerable).
    const next: Box = {
      left: shown.left,
      right: shown.right,
      top: shown.top,
      bottom: shown.bottom,
    };
    if (clampX) {
      next.left = Math.max(next.left, clip.rect.left);
      next.right = Math.min(next.right, clip.rect.right);
    }
    if (clampY) {
      next.top = Math.max(next.top, clip.rect.top);
      next.bottom = Math.min(next.bottom, clip.rect.bottom);
    }
    return {
      shown: next,
      scrolledX: clampX,
      scrolledY: clampY,
      clipped: (cutX && !clip.scrollableX) || (cutY && !clip.scrollableY),
    };
  };

  /** Sample points across an element's text lines (BT-3: never one centre point for prose). */
  const textSamplePoints = (el: Element, visible: Box): { x: number; y: number }[] => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    const wanted = rects.length
      ? [rects[0], rects[Math.floor(rects.length / 2)], rects[rects.length - 1]]
      : [visible];
    return wanted.flatMap((r) => {
      const box = intersect(r, visible);
      return box.right > box.left && box.bottom > box.top
        ? [{ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }]
        : [];
    });
  };

  /**
   * Hit-test whatever part is actually on screen. Controls use their centre;
   * `data-ux-critical` text samples first/middle/last line centres and is only
   * "obscured" when every sampled point lands on something else.
   */
  const hitTestViolation = (el: Element, target: Element, visible: Box, scrolls: boolean) => {
    if (visible.right <= visible.left || visible.bottom <= visible.top) return null;
    const critical = el.hasAttribute('data-ux-critical');
    const points = critical
      ? textSamplePoints(el, visible)
      : [{ x: (visible.left + visible.right) / 2, y: (visible.top + visible.bottom) / 2 }];
    let misses = 0,
      firstMiss = '';
    for (const p of points) {
      const hit = document.elementFromPoint(p.x, p.y);
      if (sees(hit, target) || sees(hit, el) || (scrolls && isPinnedOverlay(hit))) continue;
      misses += 1;
      firstMiss ||= `tap at ${Math.round(p.x)},${Math.round(p.y)} lands on ${hit ? describe(hit) : 'nothing'}`;
    }
    if (misses === 0) return null;
    if (critical && misses < points.length) return null;
    return {
      rule: 'obscured' as const,
      element: describe(el),
      detail: critical
        ? `${firstMiss} (all ${points.length} sampled text points covered)`
        : firstMiss,
    };
  };

  /** BT-3 upfront checks: naked truncation first, then displayed-but-zero-sized criticals. */
  const criticalBlocker = (el: Element, rect: Box): LayoutViolation | null => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    const clipped = (detail: string): LayoutViolation => ({
      rule: 'clipped',
      element: describe(el),
      detail,
    });
    if (el.hasAttribute('data-ux-truncated')) {
      const named =
        el.getAttribute('aria-label') ??
        el.getAttribute('title') ??
        el.closest('[aria-label]')?.getAttribute('aria-label') ??
        (el.textContent ?? '').trim();
      if (!named)
        return clipped(
          'marked data-ux-truncated but the full value is in neither DOM text nor an accessible name'
        );
    }
    if (!el.hasAttribute('data-ux-critical')) return null;
    return rect.right <= rect.left || rect.bottom <= rect.top
      ? clipped('zero-sized critical content (rendered box has no area)')
      : null;
  };

  const auditElement = (el: Element): LayoutViolation | null => {
    // Star Map and orbit diagrams are pannable canvases that fit the whole system: close bodies
    // overlap at the fit zoom, and zooming in (or the List view) is what separates them.
    if (el.closest('[data-testid="star-map-viewport"], [data-testid="orbit-view"]')) return null;
    // SVG nodes expose their touch target as an inner transparent <rect>.
    const target = el instanceof SVGGElement ? (el.querySelector('rect') ?? el) : el;
    const rect: Box = target.getBoundingClientRect();
    const blocker = criticalBlocker(el, rect);
    if (blocker || !isRendered(el, target.getBoundingClientRect())) return blocker;

    // The visible region = element ∩ viewport ∩ every clipping ancestor.
    let visible = rect;
    let hiddenByScrollerX = false;
    let hiddenByScrollerY = false;
    let hiddenByClip: Clip | null = null;
    const clips = clipsFor(el);
    // Tightest clip first. Scrolling can bring a cut-off part into view, so once a scroller
    // clips the control, outer ancestors only matter for the part the scroller shows: a row
    // far down a scrollable list is not "cut" by the page root just because its unscrolled
    // position lies past the root's bottom edge. Scrollability is per axis: a chip past the
    // right edge of a horizontally scrolling strip is legitimate, but the same strip cutting
    // it off vertically is still a clip (and vice versa).
    let shown = rect;
    for (const clip of clips) {
      const outcome = applyClip(shown, clip);
      shown = outcome.shown;
      hiddenByScrollerX ||= outcome.scrolledX;
      hiddenByScrollerY ||= outcome.scrolledY;
      if (outcome.clipped) hiddenByClip ??= clip;
      visible = intersect(visible, clip.rect);
    }
    visible = intersect(visible, viewport);

    if (hiddenByClip) {
      return {
        rule: 'clipped',
        element: describe(el),
        detail: `${Math.round(rect.top)}→${Math.round(rect.bottom)}px is cut by non-scrollable ${describe(hiddenByClip.owner)} (${Math.round(hiddenByClip.rect.top)}→${Math.round(hiddenByClip.rect.bottom)}px)`,
      };
    }
    if (
      (exceedsX(rect, viewport) && !hiddenByScrollerX) ||
      (exceedsY(rect, viewport) && !hiddenByScrollerY)
    ) {
      return {
        rule: 'outside-viewport',
        element: describe(el),
        detail: `box ${Math.round(rect.left)},${Math.round(rect.top)} → ${Math.round(rect.right)},${Math.round(rect.bottom)} exceeds the ${innerWidth}x${innerHeight} viewport`,
      };
    }
    return hitTestViolation(
      el,
      target,
      visible,
      clips.some((c) => c.scrollableX || c.scrollableY)
    );
  };

  document.querySelectorAll(selector).forEach((el) => {
    const violation = auditElement(el);
    if (violation) violations.push(violation);
  });
  return violations;
}

/** Every rendered control/heading must be unclipped, on-screen (or scrollable) and tappable. */
export async function auditLayout(page: Page): Promise<LayoutViolation[]> {
  return page.evaluate(collectViolations, AUDIT_SELECTOR);
}

export async function expectCleanLayout(page: Page, where: string): Promise<void> {
  const violations = await auditLayout(page);
  expect(
    violations.map((v) => `[${v.rule}] ${v.element} — ${v.detail}`),
    `${where}: clipped / obscured / off-screen controls`
  ).toEqual([]);
}

// BT-2 document-level invariants live in ./documentGeometry (re-exported for callers).
export {
  measureDocumentGeometry,
  documentGeometryViolations,
  expectNoDocumentOverflow,
  type DocumentGeometry,
  type ShellBox,
} from './documentGeometry';

/**
 * A primary CTA must be fully on screen *without scrolling* and tappable at its centre
 * (a control in a scroll container below the fold passes the audit but is still a
 * "where is the button?" bug).
 */
export async function expectVisibleWithoutScrolling(locator: Locator, where: string) {
  await expect(locator, `${where}: control missing`).toBeVisible();
  await expect(locator, `${where}: control not fully inside the viewport`).toBeInViewport({
    ratio: 1,
  });
  const reachable = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && (el.contains(hit) || hit.contains(el));
  });
  expect(reachable, `${where}: control is covered by another element`).toBe(true);
}
