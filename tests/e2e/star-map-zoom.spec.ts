/**
 * Star Map zoom contract in a real browser, on both an iOS portrait phone (390x844, touch)
 * and a desktop deck (1440x900, mouse): zooming spreads the stars apart while label type
 * and lane strokes stay crisp and the touch targets stay >= 44x44. Geometry only, no pixel
 * snapshots.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { showStarMap } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';
import { zoomOutToSector } from './helpers/mapView';

/** Glyph scale is clamped to 0.9-1.2x (GAME_CONSTANTS), so type size varies <= 1.2/0.9 overall. */
const MAX_GLYPH_RATIO = 1.2 / 0.9 + 0.001;
const MIN_TOUCH_PX = 44;

interface MapMetrics {
  zoom: number;
  /** Largest centre-to-centre distance between any two rendered stars, in screen px. */
  spread: number;
  /** Scale applied to a star's glyph group (labels, rings): read from the DOM, not font metrics. */
  glyphScale: number;
  /** Font size attribute of the star-name label (never zoom-scaled). */
  labelFontSize: string;
  laneStroke: string;
  minHit: number;
  lowZoom: boolean;
  /** Computed opacity of an off-route star-name label (faded at low zoom). */
  idleLabelOpacity: string;
}

async function metrics(page: Page): Promise<MapMetrics> {
  const map = page.getByTestId('star-map-canvas');
  // Label fades are CSS transitions: measure only once they have settled.
  await map.evaluate((root) =>
    Promise.all(
      root
        .getAnimations({ subtree: true })
        .filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished)
    )
  );
  const zoomText = await map.getByText(/^\d+\.\d+x$/).innerText();
  return map.evaluate(
    (root, zoom) => {
      const stars = Array.from(root.querySelectorAll<SVGGElement>('g[role="button"]'));
      const centers = stars.map((g) => {
        const r = g.querySelector('rect')?.getBoundingClientRect();
        return { x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 };
      });
      let spread = 0;
      for (const a of centers)
        for (const b of centers) spread = Math.max(spread, Math.hypot(a.x - b.x, a.y - b.y));
      const label = root.querySelector('g[role="button"] text');
      const glyph = root.querySelector('g[role="button"] .map-glyph');
      const scale = /scale\(([-\d.e]+)\)/.exec(glyph?.getAttribute('transform') ?? '');
      const lane = root.querySelector('[data-testid^="route-edge-"] line');
      const hits = stars.map((g) => g.querySelector('rect')?.getBoundingClientRect());
      return {
        zoom,
        spread,
        glyphScale: Number(scale?.[1] ?? 0),
        labelFontSize: label?.getAttribute('font-size') ?? '',
        laneStroke: lane ? getComputedStyle(lane).strokeWidth : '',
        lowZoom: root.getAttribute('data-low-zoom') === 'true',
        idleLabelOpacity: getComputedStyle(
          root.querySelector('.star-map-label[data-node-label="true"][data-essential="false"]') ??
            root
        ).opacity,
        minHit: Math.min(...hits.map((h) => Math.min(h?.width ?? 0, h?.height ?? 0))),
      };
    },
    Number(zoomText.replace('x', ''))
  );
}

async function press(page: Page, name: 'Zoom in' | 'Zoom out', times: number) {
  const button = page.getByTestId('star-map-canvas').getByRole('button', { name, exact: true });
  for (let i = 0; i < times && (await button.isEnabled()); i++) await button.click();
}

async function openMap(page: Page) {
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await showStarMap(page);
}

async function expectCrispZoomRange(page: Page) {
  const fit = await metrics(page);
  await press(page, 'Zoom out', 40); // stops at the zoom-out floor
  const far = await metrics(page);
  await press(page, 'Zoom in', 40); // stops at the 10x ceiling
  const close = await metrics(page);

  // A dense deck can auto-fit at the 3.0x ceiling, so fit may equal (never exceed) the max zoom.
  expect(close.zoom).toBeGreaterThanOrEqual(fit.zoom);
  expect(far.zoom).toBeLessThan(close.zoom);
  // Spatial separation scales with zoom (position projection, not glyph scaling)...
  expect(close.spread / far.spread).toBeGreaterThan((close.zoom / far.zoom) * 0.9);
  // ...while label type and lane strokes stay put in screen px.
  // (Measured from the glyph transform: rendered text boxes round to whole px per font.)
  expect(close.glyphScale / far.glyphScale).toBeLessThanOrEqual(MAX_GLYPH_RATIO);
  expect(close.labelFontSize).toBe(far.labelFontSize);
  expect(close.laneStroke).toBe(far.laneStroke);
  // Below 0.75x (sector tier) the CSS fade clears off-route labels (on iOS too); zoomed in they are solid.
  expect(far.lowZoom).toBe(true);
  expect(far.idleLabelOpacity).toBe('0');
  expect(close.lowZoom).toBe(false);
  expect(close.idleLabelOpacity).toBe('1');
  for (const m of [far, fit, close]) expect(m.minHit).toBeGreaterThanOrEqual(MIN_TOUCH_PX - 0.5);
}

test.describe.configure({ timeout: 60_000 });

test.describe('Star Map zoom (iOS portrait 390x844)', () => {
  test('zoom spreads stars; text, strokes and touch targets stay crisp', async ({ page }) => {
    await openMap(page);
    expect(await page.evaluate(() => window.innerWidth)).toBe(390);
    await expect(page.getByTestId('star-map-canvas')).toHaveCSS('touch-action', 'none');
    await expectCrispZoomRange(page);
  });

  test('tapping the own star after zooming out frames its system at the deep tier, with no sheet', async ({
    page,
  }) => {
    await openMap(page);
    await zoomOutToSector(page);
    const canvas = page.getByTestId('star-map-canvas');
    await canvas.getByRole('button', { name: /^Sol/ }).tap();
    await expect(canvas).toHaveAttribute('data-zoom-tier', 'deep');
    await expect(page.getByTestId('phase-sheet')).toBeHidden();
    await expect(page.getByTestId('map-dock')).toBeVisible();
  });
});

test.describe('Star Map zoom (desktop 1440x900)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test('zoom spreads stars; text, strokes and touch targets stay crisp', async ({ page }) => {
    await openMap(page);
    await expectCrispZoomRange(page);
  });

  test('wheel zoom spreads the stars around the cursor without inflating text', async ({
    page,
  }) => {
    await openMap(page);
    const map = page.getByTestId('star-map-canvas');
    const box = await map.boundingBox();
    if (!box) throw new Error('map has no bounding box');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // The dense deck can auto-fit at the 3.0x ceiling, so start below it to leave room to zoom in.
    await press(page, 'Zoom out', 4);
    const before = await metrics(page);
    await page.mouse.move(cx, cy);
    await page.mouse.wheel(0, -200);
    await expect.poll(async () => (await metrics(page)).zoom).toBeGreaterThan(before.zoom);

    // The wheel zoomed about the cursor, so every star is still on screen and spaced wider.
    const after = await metrics(page);
    expect(after.spread).toBeGreaterThan(before.spread);
    expect(after.glyphScale / before.glyphScale).toBeLessThanOrEqual(MAX_GLYPH_RATIO);
  });
});
