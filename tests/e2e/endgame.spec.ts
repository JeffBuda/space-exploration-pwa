/**
 * The run-over screen's Next strip tells the player to screenshot the run and
 * start a new one — and Start New Run really lands on the spaceport welcome
 * screen of the fresh run.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';

const endGame = PHASE_SCENARIOS.find((s) => s.name === 'END_GAME');

test('endgame strip says to screenshot the run, and Start New Run reaches the welcome screen', async ({
  page,
}) => {
  if (!endGame) throw new Error('missing END_GAME scenario');
  await page.setViewportSize({ width: 390, height: 844 });
  await seedGameRun(page, { state: endGame.state, lastTimestampMs: Date.now() });

  await expect(page.getByText('CODEX COMPLETE')).toBeVisible();
  const strip = page.getByTestId('objective-strip');
  await expect(strip).toContainText('Screenshot your run');
  await expect(strip).toContainText('Start New Run');
  await expect(strip).not.toContainText('Explore freely');
  if (process.env.ENDGAME_SCREENSHOTS) {
    await page.screenshot({
      path: 'artifacts/endgame-hint-screenshots/endgame.png',
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({
      path: 'artifacts/endgame-hint-screenshots/desktop-endgame.png',
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
  }

  const dock = page.getByTestId('screen-action-dock');
  await dock.getByRole('button', { name: 'Start New Run…' }).click();
  await page.getByRole('button', { name: 'Erase & start new run' }).click();

  await expect(page.getByTestId('spaceport-hub-tiles')).toBeVisible();
  await expect(page.getByText('CODEX COMPLETE')).toHaveCount(0);
  if (process.env.ENDGAME_SCREENSHOTS) {
    await page.screenshot({
      path: 'artifacts/endgame-hint-screenshots/welcome-after-new-run.png',
      fullPage: true,
    });
  }
});
