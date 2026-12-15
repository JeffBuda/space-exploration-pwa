/**
 * The Mining Probe Lander is flown with the thruster pad, so the pad must be on screen at any
 * shell height a phone gives it: a pad scrolled out of the middle region cannot be held.
 * Frame time is frozen so the geometry is measured at the first Playing frame, not mid-flight.
 * The stage shell mounts the flight only after Play (Instructions first), chromeless.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { LANDER_RUN, UNSAFE, holdMinigameClock, hubSeed } from './helpers/phaseScenarios';

const SHELLS = [
  { name: 'iPhone 15 (installed PWA)', width: 393, height: 852 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'Safari tab', width: 390, height: 750 },
  { name: 'iPhone SE', width: 375, height: 667 },
] as const;

const LANDING = {
  ...hubSeed,
  gamePhase: 'MINIGAME',
  currentLocationId: UNSAFE.systemId,
  selectedBodyId: UNSAFE.body.id,
  scannedBodyIds: [UNSAFE.body.id],
  minigames: LANDER_RUN,
} as const;

for (const shell of SHELLS) {
  test(`${shell.name}: thrusters are fully visible in the fullscreen stage, without scrolling`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: shell.width, height: shell.height });
    await holdMinigameClock(page, 'MINIGAME');
    await seedGameRun(page, { state: LANDING, lastTimestampMs: Date.now() });

    const play = page.getByRole('button', { name: 'Start Landing', exact: true });
    await expect(play).toBeVisible();
    await play.click();

    const pad = page.getByRole('group', { name: 'Thrusters' });
    await expect(pad).toBeVisible();
    const boxes = await page.evaluate(() => {
      const rect = (el: Element | null) => el?.getBoundingClientRect() ?? null;
      return {
        pad: rect(document.querySelector('[role="group"][aria-label="Thrusters"]')),
        main: rect(document.querySelector('[data-testid="screen-main"]')),
        dock: rect(document.querySelector('[data-testid="screen-action-dock"]')),
        stage: rect(document.querySelector('[data-testid="lander-stage"]')),
      };
    });
    if (!boxes.pad || !boxes.main || !boxes.stage) throw new Error('lander layout missing');

    expect(boxes.pad.top, 'pad starts inside the scroll region').toBeGreaterThanOrEqual(
      boxes.main.top
    );
    expect(boxes.pad.bottom, 'pad ends inside the scroll region').toBeLessThanOrEqual(
      boxes.main.bottom + 1
    );
    if (boxes.dock) expect(boxes.pad.bottom).toBeLessThanOrEqual(boxes.dock.top + 1);
    expect(boxes.stage.height, 'canvas keeps room to fly').toBeGreaterThanOrEqual(190);
    for (const control of await pad.getByRole('button').all()) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
}
