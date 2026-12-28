/**
 * StarBot voice on iPhone and iPad runs on the device, because the Web Speech API answers once
 * and then goes silent there. `?voice=on-device` forces that engine in any browser. A browser that
 * has not downloaded the model must ask before fetching 50 MB, and fetch nothing until it is told to.
 */
import { test, expect } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openComms } from './helpers/drawer';
import { hubSeed } from './helpers/phaseScenarios';

test.describe('StarBot on-device voice: first use', () => {
  test('asks before downloading the model, fetches nothing, and "Not now" returns to typing', async ({
    page,
  }) => {
    const modelHosts: string[] = [];
    page.on('request', (request) => {
      const { hostname } = new URL(request.url());
      if (/huggingface|jsdelivr/.test(hostname)) modelHosts.push(hostname);
    });
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    const canRecord = await page.evaluate(
      () => typeof MediaRecorder !== 'undefined' && 'mediaDevices' in navigator
    );
    test.skip(!canRecord, 'This engine cannot record audio, so the app keeps Web Speech');
    await page.goto('?voice=on-device');
    await openComms(page, 'StarBot');

    await page.getByRole('button', { name: 'Tap to speak to StarBot' }).click();
    await expect(
      page.getByRole('button', { name: /download the 50 megabyte voice model/i })
    ).toBeVisible();
    await expect(page.getByText('needs a one-time 50 MB download', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Not now, type instead' }).click();
    await expect(page.getByRole('textbox', { name: 'Message to StarBot' })).toBeVisible();
    await expect(
      page.getByText('Voice needs a one-time 50 MB download', { exact: false })
    ).toBeVisible();
    expect(modelHosts, 'nothing is fetched before the player agrees').toEqual([]);
  });
});
