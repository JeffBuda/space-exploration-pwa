import path from 'node:path';
import { expect, test } from '@playwright/test';
import { build } from 'vite';
import { MINIGAME_GOLDEN_HASH } from '../../src/lib/minigameGolden';

/** Bundles the probe for the browser, so the very same sim code runs in each engine. */
async function bundleProbe(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': path.resolve('src') } },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: path.resolve('src/game/minigameGolden.ts'),
        name: 'MinigameProbe',
        formats: ['iife'],
      },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  for (const output of outputs) {
    if ('output' in output) return output.output[0].code;
  }
  throw new Error('probe bundle produced no output');
}

test.describe('minigame determinism across JS engines', () => {
  test('the sims give the recorded verdicts in this browser engine', async ({ page }) => {
    await page.goto('about:blank');
    await page.addScriptTag({ content: await bundleProbe() });
    const hash = await page.evaluate(() => {
      const probe = (window as unknown as { MinigameProbe: { minigameGolden: () => string } })
        .MinigameProbe;
      return probe.minigameGolden();
    });
    expect(hash).toBe(MINIGAME_GOLDEN_HASH);
  });
});
