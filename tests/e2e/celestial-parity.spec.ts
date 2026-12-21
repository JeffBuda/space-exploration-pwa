/**
 * Cross-screen celestial parity: the same seeded body must carry the same
 * palette, ring count and style in the orbit view, the scan minigame, the
 * Orbiting screen and the Mining screen — and no screen may show the old
 * "Combo: … · Per tap: …" subtext under the tap-to-accelerate button.
 */
import { expect, test, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import {
  SAFE,
  SAFE_BODY_SPEC as SPEC,
  SOL_STAR_SPEC as STAR,
  SCAN_RUN,
  baseSeed,
  hubSeed,
  bodyFocus,
} from './helpers/phaseScenarios';

async function expectNoComboSubtext(page: Page) {
  await expect(page.locator('body')).not.toContainText('Combo:');
  await expect(page.locator('body')).not.toContainText('Per tap:');
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('the same body keeps its palette and rings across hub, orbiting, scan and mining', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // Star System Hub orbit view (Sol): star + the body's marker.
  await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
  await page.getByRole('button', { name: /Inspect System/ }).click();
  const star = page.getByTestId('orbit-star');
  await expect(star).toHaveAttribute('data-spectral-class', STAR.spectralClass);
  await expect(star).toHaveAttribute('data-star-color', STAR.color);
  await expect(
    page.getByTestId(`orbit-body-${SAFE.id}`).locator('[data-testid="orbit-sphere"]')
  ).toHaveAttribute('data-ring-count', String(SPEC.ringCount));
  await expectNoComboSubtext(page);

  // Orbiting screen: full-width picture above the minable elements.
  await seedGameRun(page, {
    state: baseSeed({ gamePhase: 'ORBITING_BODY', ...bodyFocus }),
    lastTimestampMs: Date.now(),
  });
  const art = page.getByTestId('celestial-body-art');
  await expect(art).toHaveAttribute('data-palette-id', String(SPEC.paletteId));
  await expect(art).toHaveAttribute('data-style-name', SPEC.styleName);
  await expect(art).toHaveAttribute('data-ring-count', String(SPEC.ringCount));
  await expect(art).toHaveAttribute('data-grid-cells', '256');
  const wrapBox = await page.getByTestId('orbiting-body-art').boundingBox();
  const elementsBox = await page.getByText('Minable Elements').boundingBox();
  expect(wrapBox).not.toBeNull();
  expect(elementsBox).not.toBeNull();
  // ~full content width at phone size (390 − screen padding), picture above the list.
  expect(wrapBox?.width).toBeGreaterThanOrEqual(340);
  expect((wrapBox?.y ?? 0) + (wrapBox?.height ?? 0)).toBeLessThanOrEqual(elementsBox?.y ?? 0);
  await expectNoComboSubtext(page);
  await expectNoHorizontalOverflow(page);

  // Scan minigame: the planet being scanned is that same body.
  await seedGameRun(page, {
    state: baseSeed({
      gamePhase: 'MINIGAME',
      minigames: SCAN_RUN,
      selectedBodyId: SAFE.id,
      currentLocationId: 'sol',
    }),
    lastTimestampMs: Date.now(),
  });
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  const canvas = page.getByTestId('planet-canvas');
  await expect(canvas).toHaveAttribute('data-palette-id', String(SPEC.paletteId));
  await expect(canvas).toHaveAttribute('data-ring-count', String(SPEC.ringCount));
  await expect(canvas).toHaveAttribute('data-style-name', SPEC.styleName);

  // Mining screen: the same picture as a tap-transparent in-flow figure
  // above the countdown (whole disc in frame, never a cropped backdrop).
  await seedGameRun(page, {
    state: baseSeed({
      gamePhase: 'LANDED_MINING',
      miningElement: SAFE.minableElements[0] ?? null,
      ...bodyFocus,
    }),
    lastTimestampMs: Date.now(),
  });
  const layer = page.getByTestId('mining-planet');
  await expect(layer).toBeVisible();
  await expect(layer).toHaveCSS('pointer-events', 'none');
  const miningArt = page.getByTestId('celestial-body-art');
  await expect(miningArt).toHaveAttribute('data-palette-id', String(SPEC.paletteId));
  await expect(miningArt).toHaveAttribute('data-ring-count', String(SPEC.ringCount));
  await expect(page.getByRole('button', { name: /Tap to accelerate/ })).toBeVisible();
  await expectNoComboSubtext(page);
  await expectNoHorizontalOverflow(page);
});

test('orbiting picture keeps parity and geometry at desktop size', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedGameRun(page, {
    state: baseSeed({ gamePhase: 'ORBITING_BODY', ...bodyFocus }),
    lastTimestampMs: Date.now(),
  });
  await expect(page.getByTestId('celestial-body-art')).toHaveAttribute(
    'data-palette-id',
    String(SPEC.paletteId)
  );
  const wrapBox = await page.getByTestId('orbiting-body-art').boundingBox();
  expect(wrapBox?.width).toBeGreaterThanOrEqual(340);
  await expectNoHorizontalOverflow(page);
  await expectNoComboSubtext(page);
});
