/**
 * The orbit sheet on a phone: the colony controls are on screen the moment the sheet opens, the
 * sheet body needs no scrolling, and the dock holds exactly one primary (cyan) button. Geometry and
 * ARIA only, no pixel snapshots.
 */
import { expect, test, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { SOL_BODY, baseSeed, bodyFocus } from './helpers/phaseScenarios';

const PHONES = [
  { name: 'iPhone 15', width: 393, height: 852 },
  { name: 'short phone', width: 360, height: 640 },
] as const;

const building = baseSeed({
  gamePhase: 'ORBITING_BODY',
  ...bodyFocus,
  colonyEstablishments: [
    { bodyId: SOL_BODY.id, progressSeconds: 20, establishedAtElapsedSeconds: 0 },
  ],
});

const offer = baseSeed({ gamePhase: 'ORBITING_BODY', ...bodyFocus });

async function openOrbit(page: Page, state: typeof offer, size: (typeof PHONES)[number]) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('phase-sheet')).toBeVisible();
}

async function expectInViewport(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport?.height ?? 0);
}

for (const phone of PHONES) {
  test.describe(`orbit sheet on a ${phone.name} (${String(phone.width)}x${String(phone.height)})`, () => {
    test('a build under way: Colony Status and Tap to accelerate are in view without scrolling', async ({
      page,
    }) => {
      await openOrbit(page, building, phone);
      const sheet = page.getByTestId('phase-sheet');
      await expect(sheet).toHaveAttribute('data-size', 'tall');
      await expect(page.getByRole('button', { name: /Tap to accelerate/ })).toBeInViewport();
      await expect(page.getByRole('button', { name: /Colony Status/ })).toBeInViewport();
      await expectInViewport(page, 'phase-sheet');
      await expectInViewport(page, 'screen-action-dock');
    });

    test('a build under way: exactly one primary button, and it is Tap to accelerate', async ({
      page,
    }) => {
      await openOrbit(page, building, phone);
      const primaries = page.getByTestId('phase-sheet').locator('button.bg-primary');
      await expect(primaries).toHaveCount(1);
      await expect(primaries).toContainText('Tap to accelerate');
    });

    test('the sheet body needs no scrolling while a colony is built', async ({ page }) => {
      // The elements list below an offer grows with the body, so only the roomy phone must fit it.
      const states = phone.height >= 800 ? [building, offer] : [building];
      for (const state of states) {
        await openOrbit(page, state, phone);
        const overflow = await page
          .getByTestId('phase-sheet-body')
          .evaluate((body) => body.scrollHeight - body.clientHeight);
        expect(overflow).toBeLessThanOrEqual(1);
      }
    });

    test('no colony yet: exactly one primary button, and it is Land', async ({ page }) => {
      await openOrbit(page, offer, phone);
      const primaries = page.getByTestId('phase-sheet').locator('button.bg-primary');
      await expect(primaries).toHaveCount(1);
      await expect(primaries).toHaveText('Land');
      await expect(page.getByRole('button', { name: 'Establish Colony' })).toBeInViewport();
    });
  });
}

test('the hero banner stays compact: the planet no longer takes half the screen', async ({
  page,
}) => {
  await openOrbit(page, building, PHONES[0]);
  const hero = await page.getByTestId('orbiting-body-art').boundingBox();
  expect(hero?.height ?? 0).toBeLessThanOrEqual(160);
  expect(hero?.width ?? 0).toBeGreaterThanOrEqual(340);
  await expect(page.getByTestId('celestial-body-art')).toBeVisible();
});
