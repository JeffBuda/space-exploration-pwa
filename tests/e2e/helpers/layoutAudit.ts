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

/** Everything a finger can hit, plus headings/readouts that must never be cut off. */
const AUDIT_SELECTOR =
  'button, a[href], input:not([type="hidden"]), select, textarea, ' +
  '[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], ' +
  '[role="menuitem"], [role="progressbar"], h1, h2, h3';

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function collectViolations(selector: string): LayoutViolation[] {
  const TOLERANCE = 1;
  const violations: LayoutViolation[] = [];
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };

  const describe = (el: Element): string => {
    const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 36);
    const testId = el.getAttribute('data-testid');
    return `<${el.tagName.toLowerCase()}${testId ? ` data-testid=${testId}` : ''}> "${label}"`;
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
  const clipsOverflow = (value: string): boolean => value !== 'visible';
  const scrollsX = (style: CSSStyleDeclaration, el: Element): boolean =>
    /(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + TOLERANCE;
  const scrollsY = (style: CSSStyleDeclaration, el: Element): boolean =>
    /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + TOLERANCE;

  interface Clip {
    rect: { left: number; top: number; right: number; bottom: number };
    scrollableX: boolean;
    scrollableY: boolean;
    owner: Element;
  }

  /** Every ancestor that clips this element, tightest first. */
  const clipsFor = (el: Element): Clip[] => {
    const clips: Clip[] = [];
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (!clipsOverflow(style.overflowX) && !clipsOverflow(style.overflowY)) continue;
      const r = node.getBoundingClientRect();
      clips.push({
        rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
        scrollableX: scrollsX(style, node),
        scrollableY: scrollsY(style, node),
        owner: node,
      });
    }
    return clips;
  };

  const sees = (point: Element | null, target: Element): boolean =>
    point !== null && (target.contains(point) || point.contains(target));
  /** A sticky/fixed bar (e.g. pinned Engage warp/Clear) legitimately overlays content that can scroll clear of it. */
  const isPinnedOverlay = (point: Element | null): boolean => {
    for (let node = point; node; node = node.parentElement) {
      const position = getComputedStyle(node).position;
      if (position === 'sticky' || position === 'fixed') return true;
    }
    return false;
  };

  interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  const toBox = (r: DOMRect | Box): Box => ({
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
  });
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
  const px = (n: number): number => Math.round(n);

  interface ClipOutcome {
    shown: Box;
    scrolledX: boolean;
    scrolledY: boolean;
    clipped: boolean;
  }

  /**
   * One clipping ancestor vs. the part still shown: scrollable axes clamp `shown` to the
   * clip (scrolling can bring that part into view), a cut on a non-scrollable axis is a clip.
   */
  const applyClip = (shown: Box, clip: Clip): ClipOutcome => {
    const cutX = exceedsX(shown, clip.rect);
    const cutY = exceedsY(shown, clip.rect);
    const clampX = cutX && clip.scrollableX;
    const clampY = cutY && clip.scrollableY;
    return {
      shown: {
        left: clampX ? Math.max(shown.left, clip.rect.left) : shown.left,
        right: clampX ? Math.min(shown.right, clip.rect.right) : shown.right,
        top: clampY ? Math.max(shown.top, clip.rect.top) : shown.top,
        bottom: clampY ? Math.min(shown.bottom, clip.rect.bottom) : shown.bottom,
      },
      scrolledX: clampX,
      scrolledY: clampY,
      clipped: (cutX && !clip.scrollableX) || (cutY && !clip.scrollableY),
    };
  };

  /** Hit-test the centre of whatever part of the control is actually on screen. */
  const hitTestViolation = (el: Element, target: Element, visible: Box, scrolls: boolean) => {
    if (visible.right <= visible.left || visible.bottom <= visible.top) return null;
    const cx = (visible.left + visible.right) / 2;
    const cy = (visible.top + visible.bottom) / 2;
    const hit = document.elementFromPoint(cx, cy);
    const scrollsClear = scrolls && isPinnedOverlay(hit);
    if (sees(hit, target) || sees(hit, el) || scrollsClear) return null;
    return {
      rule: 'obscured' as const,
      element: describe(el),
      detail: `tap at ${px(cx)},${px(cy)} lands on ${hit ? describe(hit) : 'nothing'}`,
    };
  };

  const auditElement = (el: Element): LayoutViolation | null => {
    // SVG nodes expose their touch target as an inner transparent <rect>.
    const target = el instanceof SVGGElement ? (el.querySelector('rect') ?? el) : el;
    const rect = toBox(target.getBoundingClientRect());
    if (!isRendered(el, target.getBoundingClientRect())) return null;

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
        detail:
          `${px(rect.top)}→${px(rect.bottom)}px is cut by non-scrollable ` +
          `${describe(hiddenByClip.owner)} (${px(hiddenByClip.rect.top)}→${px(hiddenByClip.rect.bottom)}px)`,
      };
    }
    if (
      (exceedsX(rect, viewport) && !hiddenByScrollerX) ||
      (exceedsY(rect, viewport) && !hiddenByScrollerY)
    ) {
      return {
        rule: 'outside-viewport',
        element: describe(el),
        detail: `box ${px(rect.left)},${px(rect.top)} → ${px(rect.right)},${px(rect.bottom)} exceeds the ${innerWidth}x${innerHeight} viewport`,
      };
    }
    return hitTestViolation(
      el,
      target,
      visible,
      clips.some((c) => c.scrollableX || c.scrollableY)
    );
  };

  for (const el of Array.from(document.querySelectorAll(selector))) {
    const violation = auditElement(el);
    if (violation) violations.push(violation);
  }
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

/**
 * Document-level invariants (BT-2): on supported phone layouts the shell is
 * viewport-contained (`h-dvh`, `overflow-hidden`), so the *document* must never
 * overflow or scroll — only explicitly designated descendants may scroll internally.
 * `auditLayout` cannot express this: every control can be unclipped inside its
 * scroller while the page itself grows past the viewport.
 */
export interface ShellBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface DocumentGeometry {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly scrollX: number;
  readonly scrollY: number;
  readonly docScrollWidth: number;
  readonly docScrollHeight: number;
  readonly docClientWidth: number;
  readonly docClientHeight: number;
  readonly bodyScrollWidth: number;
  readonly bodyScrollHeight: number;
  readonly shell: ShellBox | null;
}

/** Same 1px subpixel-rounding allowance the control audit uses; anything larger is real overflow. */
const DOCUMENT_TOLERANCE = 1;

const roundPx = (n: number): number => Math.round(n);

/** Pure: dimensions in, human-readable violations out. `requireShell` asserts the app shell was found. */
export function documentGeometryViolations(g: DocumentGeometry, requireShell = false): string[] {
  const violations: string[] = [];
  const scrollWidth = Math.max(g.docScrollWidth, g.bodyScrollWidth);
  const scrollHeight = Math.max(g.docScrollHeight, g.bodyScrollHeight);
  if (scrollWidth > g.docClientWidth + DOCUMENT_TOLERANCE) {
    violations.push(
      `horizontal document overflow: scrollWidth ${roundPx(scrollWidth)} exceeds ` +
        `clientWidth ${roundPx(g.docClientWidth)} by ${roundPx(scrollWidth - g.docClientWidth)}px`
    );
  }
  if (scrollHeight > g.docClientHeight + DOCUMENT_TOLERANCE) {
    violations.push(
      `vertical document overflow: scrollHeight ${roundPx(scrollHeight)} exceeds ` +
        `clientHeight ${roundPx(g.docClientHeight)} by ${roundPx(scrollHeight - g.docClientHeight)}px`
    );
  }
  if (Math.abs(g.scrollX) > DOCUMENT_TOLERANCE) {
    violations.push(`document scrolled horizontally: scrollX=${roundPx(g.scrollX)}`);
  }
  if (Math.abs(g.scrollY) > DOCUMENT_TOLERANCE) {
    violations.push(`document scrolled vertically: scrollY=${roundPx(g.scrollY)}`);
  }
  if (g.shell === null) {
    if (requireShell) violations.push('app shell not found (no element with the shell test id)');
  } else if (
    g.shell.left < -DOCUMENT_TOLERANCE ||
    g.shell.top < -DOCUMENT_TOLERANCE ||
    g.shell.right > g.innerWidth + DOCUMENT_TOLERANCE ||
    g.shell.bottom > g.innerHeight + DOCUMENT_TOLERANCE
  ) {
    violations.push(
      `app shell exceeds the viewport: box ${roundPx(g.shell.left)},${roundPx(g.shell.top)} → ` +
        `${roundPx(g.shell.right)},${roundPx(g.shell.bottom)} vs inner ${roundPx(g.innerWidth)}x${roundPx(g.innerHeight)}`
    );
  }
  return violations;
}

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function measureInPage(shellTestId: string): DocumentGeometry {
  const de = document.documentElement;
  const r = document.querySelector(`[data-testid="${shellTestId}"]`)?.getBoundingClientRect();
  return {
    innerWidth,
    innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    docScrollWidth: de.scrollWidth,
    docScrollHeight: de.scrollHeight,
    docClientWidth: de.clientWidth,
    docClientHeight: de.clientHeight,
    bodyScrollWidth: document.body?.scrollWidth ?? 0,
    bodyScrollHeight: document.body?.scrollHeight ?? 0,
    shell: r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null,
  };
}

export async function measureDocumentGeometry(
  page: Page,
  shellTestId = 'app-shell'
): Promise<DocumentGeometry> {
  return page.evaluate(measureInPage, shellTestId);
}

/**
 * Asserts the document itself neither overflows nor scrolled, and the app shell fits
 * the viewport. Descendant scrollers are deliberately not looked at: internal
 * scrolling is legitimate, document scrolling is not.
 */
export async function expectNoDocumentOverflow(
  page: Page,
  where: string,
  options?: { readonly shellTestId?: string; readonly requireShell?: boolean }
): Promise<void> {
  const shellTestId = options?.shellTestId ?? 'app-shell';
  const g = await measureDocumentGeometry(page, shellTestId);
  const diagnostics =
    `inner ${roundPx(g.innerWidth)}x${roundPx(g.innerHeight)}, ` +
    `scroll offsets ${roundPx(g.scrollX)},${roundPx(g.scrollY)}, ` +
    `document scroll ${roundPx(g.docScrollWidth)}x${roundPx(g.docScrollHeight)} vs ` +
    `client ${roundPx(g.docClientWidth)}x${roundPx(g.docClientHeight)}, ` +
    `shell ${g.shell ? `${roundPx(g.shell.right - g.shell.left)}x${roundPx(g.shell.bottom - g.shell.top)}` : 'missing'}`;
  expect(
    documentGeometryViolations(g, options?.requireShell ?? true),
    `${where}: document-level overflow — ${diagnostics}`
  ).toEqual([]);
}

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
