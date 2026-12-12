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
 * must never need a scroll to find. Marked critical content (`data-ux-critical`) also
 * gets sampled hit-testing, truncation rules, and collapse detection (BT-3/BT-4).
 */
import { expect, type Locator, type Page } from '@playwright/test';

export interface LayoutViolation {
  readonly rule: 'clipped' | 'obscured' | 'outside-viewport' | 'collapsed';
  readonly element: string;
  readonly detail: string;
}

/** Page-side audit geometry types (annotations only — erased before serialization). */
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Clip {
  rect: Box;
  scrollableX: boolean;
  scrollableY: boolean;
  owner: Element;
}

interface ClipOutcome {
  shown: Box;
  scrolledX: boolean;
  scrolledY: boolean;
  clipped: boolean;
  cutX: boolean;
  cutY: boolean;
}

/**
 * Everything a finger can hit, plus headings/readouts that must never be cut off, plus
 * opt-in critical content (`data-ux-critical`, BT-3): important non-interactive text
 * and values a designer marks at the component boundary. Not every element is marked —
 * only text whose clipping or covering a player would actually notice.
 */
const AUDIT_SELECTOR =
  'button, a[href], input:not([type="hidden"]), select, textarea, ' +
  '[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], ' +
  '[role="menuitem"], [role="progressbar"], h1, h2, h3, [data-ux-critical]';

/** The interactive subset of the audit selector (centre-tap tested, not sampled). */
const INTERACTIVE_SELECTOR =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], ' +
  '[role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"]';

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function collectViolations(arg: {
  readonly selector: string;
  readonly interactiveSelector: string;
  readonly documentScrolls?: boolean;
}): LayoutViolation[] {
  const { selector, interactiveSelector } = arg;
  const TOLERANCE = 1;
  // Index by Number(cutY) + Number(cutX) * 2; entry 0 is unreachable (a clip cuts some axis).
  const CLIP_AXES = ['', 'the vertical axis', 'the horizontal axis', 'both axes'];
  // Storybook's preview canvas scrolls legitimately (BT-6): below-fold story
  // controls are reachable by scrolling it, unlike the app shell document.
  const docScrollsX =
    arg.documentScrolls === true && document.documentElement.scrollWidth > innerWidth + TOLERANCE;
  const docScrollsY =
    arg.documentScrolls === true && document.documentElement.scrollHeight > innerHeight + TOLERANCE;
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
      cutX,
      cutY,
    };
  };

  /**
   * Hit-test whatever part is actually on screen. Small interactive controls must take
   * a tap at their centre. Large controls and marked non-interactive text (multiline/
   * inline boxes have no single representative point) are sampled on a 3x3 grid:
   * text fails only when most samples land elsewhere, while a control additionally
   * fails when its centre sample misses — a mostly-covered button with a free centre
   * sliver is still mostly covered.
   */
  const countsAsHit = (
    hit: Element | null,
    target: Element,
    el: Element,
    scrolls: boolean
  ): boolean => sees(hit, target) || sees(hit, el) || (scrolls && isPinnedOverlay(hit));

  const obscuredViolation = (
    el: Element,
    target: Element,
    visible: Box,
    scrolls: boolean,
    sampled: boolean,
    centreMustHit: boolean
  ): LayoutViolation | null => {
    if (visible.right <= visible.left || visible.bottom <= visible.top) return null;
    const box = `${px(visible.left)},${px(visible.top)} → ${px(visible.right)},${px(visible.bottom)}`;
    const fractions = sampled ? [0.2, 0.5, 0.8] : [0.5];
    let misses = 0,
      total = 0;
    let firstMiss: Element | null = null;
    let detail: string | null = null;
    for (const fy of fractions) {
      for (const fx of fractions) {
        total += 1;
        const x = visible.left + (visible.right - visible.left) * fx;
        const y = visible.top + (visible.bottom - visible.top) * fy;
        const hit = document.elementFromPoint(x, y);
        if (countsAsHit(hit, target, el, scrolls)) continue;
        // The centre tap: the only sample when unsampled, sample 5 of 9 when sampled.
        if (!sampled || total === 5) {
          detail ??= `tap at ${px(x)},${px(y)} lands on ${hit ? describe(hit) : 'nothing'} (visible box ${box})`;
        }
        misses += 1;
        firstMiss ??= hit;
      }
    }
    if (detail !== null && (centreMustHit || !sampled)) {
      return { rule: 'obscured', element: describe(el), detail };
    }
    if (!sampled || misses <= total / 2) return null;
    return {
      rule: 'obscured',
      element: describe(el),
      detail:
        `${misses}/${total} sample points over the visible box ${box} land on ` +
        `${firstMiss ? describe(firstMiss) : 'nothing'} (mostly obscured)`,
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
    let clipAxis = '';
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
      if (outcome.clipped && hiddenByClip === null) {
        hiddenByClip = clip;
        clipAxis = CLIP_AXES[Number(outcome.cutY) + Number(outcome.cutX) * 2] ?? '';
      }
      visible = intersect(visible, clip.rect);
    }
    visible = intersect(visible, viewport);

    if (hiddenByClip) {
      return {
        rule: 'clipped',
        element: describe(el),
        detail:
          `box ${px(rect.left)},${px(rect.top)} → ${px(rect.right)},${px(rect.bottom)} is cut on ${clipAxis} ` +
          `by non-scrollable ${describe(hiddenByClip.owner)} ` +
          `(box ${px(hiddenByClip.rect.left)},${px(hiddenByClip.rect.top)} → ${px(hiddenByClip.rect.right)},${px(hiddenByClip.rect.bottom)})`,
      };
    }
    if (
      (exceedsX(rect, viewport) && !hiddenByScrollerX && !docScrollsX) ||
      (exceedsY(rect, viewport) && !hiddenByScrollerY && !docScrollsY)
    ) {
      return {
        rule: 'outside-viewport',
        element: describe(el),
        detail: `box ${px(rect.left)},${px(rect.top)} → ${px(rect.right)},${px(rect.bottom)} exceeds the ${innerWidth}x${innerHeight} viewport`,
      };
    }
    const scrolls = clips.some((c) => c.scrollableX || c.scrollableY);
    const interactive = el.matches(interactiveSelector);
    // Sampling replaces the single centre tap for marked text and for large controls,
    // whose covered majority a lucky centre hit must not hide.
    const large = visible.right - visible.left >= 160 || visible.bottom - visible.top >= 160;
    const sampled = interactive ? large : el.hasAttribute('data-ux-critical');
    return obscuredViolation(el, target, visible, scrolls, sampled, interactive);
  };

  for (const el of Array.from(document.querySelectorAll(selector))) {
    const violation = auditElement(el);
    if (violation) violations.push(violation);
  }
  return violations;
}

/**
 * Text-level rules for marked critical content (BT-3 truncation, BT-4 collapse), kept
 * as their own page-side audit so `collectViolations` stays within budget.
 * Self-contained like it. Marked text may truncate only when declared intentional
 * (`data-ux-truncation="intentional"`) and the full value stays reachable via a
 * `title`/`aria-label` on the element or a close ancestor. A marked element that is
 * meant to be visible but collapsed to a zero-sized box is a defect; legitimately
 * hidden states (a `display:none` ancestor, `aria-hidden`/`inert`) are not.
 */
function collectCriticalTextViolations(selector: string): LayoutViolation[] {
  const TOLERANCE = 1;
  const px = (n: number): number => Math.round(n);
  const describe = (el: Element): string => {
    const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 36);
    const testId = el.getAttribute('data-testid');
    return `<${el.tagName.toLowerCase()}${testId ? ` data-testid=${testId}` : ''}> "${label}"`;
  };
  const intendedVisible = (el: Element, style: CSSStyleDeclaration): boolean => {
    if (style.visibility === 'hidden' || el.closest('[aria-hidden="true"], [inert]')) return false;
    for (let node: Element | null = el; node; node = node.parentElement) {
      if (getComputedStyle(node).display === 'none') return false;
    }
    return true;
  };
  const truncationAxis = (el: Element, style: CSSStyleDeclaration): string | null => {
    const clamp = style.getPropertyValue('-webkit-line-clamp');
    const cutsX =
      /(hidden|clip)/.test(style.overflowX) &&
      style.whiteSpace === 'nowrap' &&
      el.scrollWidth > el.clientWidth + TOLERANCE;
    const cutsY =
      clamp !== '' &&
      clamp !== 'none' &&
      clamp !== 'normal' &&
      /(hidden|clip)/.test(style.overflowY) &&
      el.scrollHeight > el.clientHeight + TOLERANCE;
    if (cutsX) return `${px(el.scrollWidth)}px of text in a ${px(el.clientWidth)}px nowrap box`;
    if (cutsY) return `${px(el.scrollHeight)}px of text in a ${px(el.clientHeight)}px clamped box`;
    return null;
  };
  const violations: LayoutViolation[] = [];
  for (const el of Array.from(document.querySelectorAll(selector))) {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (intendedVisible(el, style) && (rect.width < 1 || rect.height < 1)) {
      violations.push({
        rule: 'collapsed',
        element: describe(el),
        detail:
          `critical element collapsed to ${px(rect.width)}x${px(rect.height)}px ` +
          `(display:${style.display}, visibility:${style.visibility})`,
      });
      continue;
    }
    const axis = truncationAxis(el, style);
    if (axis === null) continue;
    if (el.getAttribute('data-ux-truncation') !== 'intentional') {
      violations.push({
        rule: 'clipped',
        element: describe(el),
        detail: `critical text is truncated (${axis}) without data-ux-truncation="intentional"`,
      });
      continue;
    }
    const named = el.closest('[title], [aria-label]');
    if (!named?.getAttribute('title') && !named?.getAttribute('aria-label')) {
      violations.push({
        rule: 'clipped',
        element: describe(el),
        detail: `critical text is intentionally truncated (${axis}) but no title/aria-label carries the full value`,
      });
    }
  }
  return violations;
}

export interface AuditLayoutOptions {
  /** Treat document scrolling as permitted (Storybook preview canvas, BT-6). Default false: the app document must not scroll. */
  readonly documentScrolls?: boolean;
}

/** Every rendered control/heading/critical text must be unclipped, on-screen (or scrollable) and tappable/visible. */
export async function auditLayout(
  page: Page,
  options?: AuditLayoutOptions
): Promise<LayoutViolation[]> {
  const [controls, criticalText] = await Promise.all([
    page.evaluate(collectViolations, {
      selector: AUDIT_SELECTOR,
      interactiveSelector: INTERACTIVE_SELECTOR,
      documentScrolls: options?.documentScrolls,
    }),
    page.evaluate(collectCriticalTextViolations, '[data-ux-critical]'),
  ]);
  return [...controls, ...criticalText];
}

export async function expectCleanLayout(
  page: Page,
  where: string,
  options?: AuditLayoutOptions
): Promise<void> {
  const violations = await auditLayout(page, options);
  expect(
    violations.map((v) => `[${v.rule}] ${v.element} — ${v.detail}`),
    `${where}: clipped / obscured / off-screen controls`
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
