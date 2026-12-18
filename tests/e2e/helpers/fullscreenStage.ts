import { expect, type Page } from '@playwright/test';

/** Chrome that must never mount around a minigame, in any of its three stages. */
const CHROME_TEST_IDS = [
  'top-hud-bar',
  'hud-help-button',
  'bottom-drawer',
  'bottom-drawer-layer',
  'drawer-dock-spacer',
  'desktop-deck',
  'screen-action-dock',
] as const;

/** Sub-pixel layout rounding and the centering of odd-width content. */
const TOLERANCE_PX = 2;

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

interface Overflow {
  readonly x: number;
  readonly y: number;
}

interface StageLayout {
  readonly viewport: { readonly width: number; readonly height: number };
  readonly shell: Box | null;
  readonly documentOverflow: Overflow;
  readonly scroller: Overflow | null;
  readonly content: Box | null;
  readonly contentExtent: Box | null;
  readonly dock: Box | null;
  readonly dockExtent: Box | null;
}

/*
 * The functions below are serialized into the page by `page.evaluate`, so each one is
 * self-contained: it may use the DOM but nothing from this module's scope.
 */

/** Where the stage, its scroll region, its column and its dock sit, and how much overflows. */
function measureLayout(): StageLayout {
  const box = (el: Element | null): Box | null => {
    if (!el) return null;
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  // The extent of the visible controls and drawings. Wrappers and transformed internals (a
  // progress fill parked off to one side) say nothing about centering; prose is left-aligned.
  const extent = (root: Element | null): Box | null => {
    if (!root) return null;
    const drawn = 'button, input, canvas, svg, [role="progressbar"], [role="slider"]';
    const rects = [...root.querySelectorAll(drawn)]
      .map((el) => el.getBoundingClientRect())
      .filter((rect) => rect.width >= 2 && rect.height >= 2);
    if (rects.length === 0) return null;
    return {
      left: Math.min(...rects.map((rect) => rect.left)),
      top: Math.min(...rects.map((rect) => rect.top)),
      right: Math.max(...rects.map((rect) => rect.right)),
      bottom: Math.max(...rects.map((rect) => rect.bottom)),
    };
  };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const main = document.querySelector('[data-testid="screen-main"]');
  const content = document.querySelector('[data-testid="fullscreen-stage-content"]');
  const dock = document.querySelector('[data-testid="fullscreen-stage-dock"]');
  return {
    viewport: { width: vw, height: vh },
    shell: box(document.querySelector('[data-testid="app-shell"]')),
    documentOverflow: {
      x: document.documentElement.scrollWidth - vw,
      y: document.documentElement.scrollHeight - vh,
    },
    scroller: main
      ? { x: main.scrollWidth - main.clientWidth, y: main.scrollHeight - main.clientHeight }
      : null,
    content: box(content),
    contentExtent: extent(content),
    dock: box(dock),
    dockExtent: extent(dock),
  };
}

/** Every control that is outside the viewport or covered by something else at its center. */
function findClippedControls(): string[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const label = (el: Element): string =>
    el.getAttribute('aria-label') ?? ((el.textContent ?? '').trim().slice(0, 30) || el.tagName);
  const offenders: string[] = [];
  const stage = document.querySelector('[data-testid="fullscreen-stage"]');
  const controls = stage?.querySelectorAll('button, input, canvas, [role="slider"]') ?? [];
  for (const el of controls) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    const inside =
      rect.left >= -1 && rect.top >= -1 && rect.right <= vw + 1 && rect.bottom <= vh + 1;
    const hit = document.elementFromPoint(
      Math.min(Math.max(rect.left + rect.width / 2, 0), vw - 1),
      Math.min(Math.max(rect.top + rect.height / 2, 0), vh - 1)
    );
    if (!inside) offenders.push(`${label(el)} is outside the viewport`);
    else if (!hit || !(el.contains(hit) || hit.contains(el)))
      offenders.push(`${label(el)} is covered by another element`);
  }
  return offenders;
}

/** Every rendered line of text that is not fully inside the viewport. */
function findClippedText(): string[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const offenders: string[] = [];
  const stage = document.querySelector('[data-testid="fullscreen-stage"]');
  const walker = document.createTreeWalker(stage ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.textContent ?? '').trim();
    const host = node.parentElement;
    if (!text || !host || host.getBoundingClientRect().width < 2) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, right, top, bottom } = range.getBoundingClientRect();
    if (left < -1 || right > vw + 1 || top < -1 || bottom > vh + 1)
      offenders.push(`text "${text.slice(0, 24)}" is outside the viewport`);
  }
  return offenders;
}

/** Buttons at least this wide, alone in their row, are slab CTAs; tiles, keys and pads are not. */
const SLAB_BUTTON_PX = 200;

/** Every slab button whose center is off the viewport's vertical center line. */
function findOffCenterSlabs(minWidth: number): string[] {
  const middle = window.innerWidth / 2;
  const stage = document.querySelector('[data-testid="fullscreen-stage"]');
  const rects = [...(stage?.querySelectorAll('button') ?? [])].map((el) => ({
    el,
    rect: el.getBoundingClientRect(),
  }));
  const offenders: string[] = [];
  for (const { el, rect } of rects) {
    if (rect.width < minWidth) continue;
    const sharesRow = rects.some(
      (other) =>
        other.el !== el &&
        other.rect.width > 0 &&
        other.rect.top < rect.bottom - 1 &&
        other.rect.bottom > rect.top + 1
    );
    const off = Math.abs(rect.left + rect.width / 2 - middle);
    if (!sharesRow && off > 2)
      offenders.push(
        `"${(el.textContent ?? '').trim().slice(0, 24)}" is ${String(Math.round(off))}px off center`
      );
  }
  return offenders;
}

/** Where the first line of plain text (not inside a control) is drawn, in viewport pixels. */
function firstTextPoint(): { x: number; y: number } | null {
  const stage = document.querySelector('[data-testid="fullscreen-stage"]');
  if (!stage) return null;
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const host = node.parentElement;
    if (!(node.textContent ?? '').trim() || !host || host.closest('button, [role="slider"]'))
      continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0)
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return null;
}

/** No HUD, help pill, drawer, deck or shell action dock is mounted: the stage is chromeless. */
export async function expectNoChrome(page: Page, where: string): Promise<void> {
  for (const testId of CHROME_TEST_IDS) {
    await expect(page.getByTestId(testId), `${where}: ${testId} must not mount`).toHaveCount(0);
  }
  await expect(page.getByTestId('app-shell'), `${where}: shell chrome`).toHaveAttribute(
    'data-screen-chrome',
    'none'
  );
}

function expectCloseTo(actual: number, expected: number, message: string): void {
  expect(
    Math.abs(actual - expected),
    `${message} (${String(actual)} vs ${String(expected)})`
  ).toBeLessThanOrEqual(TOLERANCE_PX);
}

/**
 * Rapid taps never select text: the stage opts out of selection, and a triple tap on its text
 * (what a fast tap sequence looks like to the browser) leaves nothing selected.
 */
export async function expectNoTextSelection(page: Page, where: string): Promise<void> {
  const userSelect = await page
    .getByTestId('fullscreen-stage')
    .evaluate((el) => getComputedStyle(el).userSelect);
  expect(userSelect, `${where}: stage must disable text selection`).toBe('none');
  const point = await page.evaluate(firstTextPoint);
  if (!point) return;
  await page.mouse.click(point.x, point.y, { clickCount: 3 });
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  expect(selected, `${where}: rapid taps selected text`).toBe('');
}

/** The shell is exactly the viewport and neither the page nor the stage scrolls. */
function expectFitsViewport(layout: StageLayout, where: string): void {
  const { shell, scroller, documentOverflow, viewport } = layout;
  if (!shell || !scroller) throw new Error(`${where}: the fullscreen stage did not mount`);
  expectCloseTo(shell.left, 0, `${where}: shell left edge`);
  expectCloseTo(shell.top, 0, `${where}: shell top edge`);
  expectCloseTo(shell.right, viewport.width, `${where}: shell spans the viewport width`);
  expectCloseTo(shell.bottom, viewport.height, `${where}: shell spans the viewport height`);
  expect(documentOverflow.y, `${where}: the page scrolls vertically`).toBeLessThanOrEqual(1);
  expect(documentOverflow.x, `${where}: the page scrolls horizontally`).toBeLessThanOrEqual(1);
  expect(scroller.y, `${where}: content is taller than the screen and cut off`).toBeLessThanOrEqual(
    1
  );
  expect(scroller.x, `${where}: content is wider than the screen and cut off`).toBeLessThanOrEqual(
    1
  );
}

/** The stage column and what is drawn in it are centered across the width, and down the height. */
function expectCentered(layout: StageLayout, where: string): void {
  const { content, contentExtent, dock, dockExtent, viewport } = layout;
  if (!content) throw new Error(`${where}: the fullscreen stage did not mount`);
  expectCloseTo(content.left, viewport.width - content.right, `${where}: column across the width`);
  if (contentExtent) {
    expectCloseTo(
      contentExtent.left,
      viewport.width - contentExtent.right,
      `${where}: the drawn content across the width`
    );
  }
  const floor = dockExtent?.top ?? viewport.height;
  expectCloseTo(
    content.top,
    floor - content.bottom,
    `${where}: content in the height above the ${dock ? 'dock' : 'bottom'}`
  );
  if (dock) {
    expect(dock.bottom, `${where}: dock is inside the viewport`).toBeLessThanOrEqual(
      viewport.height + 1
    );
    expect(dock.left, `${where}: dock is inside the viewport`).toBeGreaterThanOrEqual(-1);
    expect(dock.right, `${where}: dock is inside the viewport`).toBeLessThanOrEqual(
      viewport.width + 1
    );
  }
}

/**
 * The stage renders fully fullscreen: chromeless, the shell exactly the viewport, nothing
 * scrolling (so nothing is cut off), every control and line of text inside the viewport and
 * uncovered, the content centered across the width and down the height above the dock, and no
 * text selection from rapid taps.
 */
export async function expectFullscreenStage(page: Page, where: string): Promise<void> {
  await expectNoChrome(page, where);
  // A game's code loads on first use: measure the game, not its loading notice.
  await expect(page.getByText('Loading game'), `${where}: still loading`).toHaveCount(0);
  const layout = await page.evaluate(measureLayout);
  expectFitsViewport(layout, where);
  const clipped = [
    ...(await page.evaluate(findClippedControls)),
    ...(await page.evaluate(findClippedText)),
  ];
  expect(clipped, `${where}: content clipped or covered`).toEqual([]);
  expect(
    await page.evaluate(findOffCenterSlabs, SLAB_BUTTON_PX),
    `${where}: wide buttons are off-center`
  ).toEqual([]);
  expectCentered(layout, where);
  await expectNoTextSelection(page, where);
}
