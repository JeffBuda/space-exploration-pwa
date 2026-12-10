import { test, expect, type Page } from '@playwright/test';

const STORYBOOK_URL = `http://localhost:${process.env.STORYBOOK_PORT ?? '6006'}`;

const SANDBOX_STORIES = [
  '03-minigames-signal-jammer--playable',
  '03-minigames-mining-probe-lander--playable',
  '03-minigames-signal-jammer--autoplay-oracle',
  '03-minigames-mining-probe-lander--autoplay-oracle',
  '03-minigames-soldiering--playable',
  '03-minigames-soldiering--autoplay-oracle',
];

async function openStory(page: Page, id: string, args = ''): Promise<void> {
  const suffix = args ? `&args=${args}` : '';
  await page.goto(`${STORYBOOK_URL}/iframe.html?id=${id}&viewMode=story${suffix}`);
  await page.locator('#storybook-root').waitFor({ state: 'visible' });
}

const verdict = (page: Page) => page.getByTestId('sandbox-verdict');

test.describe('Minigame sandbox stories play to a win', () => {
  test('every game has a Playable and an Autoplay story', async () => {
    const res = await fetch(`${STORYBOOK_URL}/index.json`);
    const data = (await res.json()) as { entries: Record<string, unknown> };
    for (const id of SANDBOX_STORIES) expect(Object.keys(data.entries)).toContain(id);
  });

  test('Signal Jammer Playable: tuning the sliders onto the carrier wins', async ({ page }) => {
    await openStory(page, '03-minigames-signal-jammer--playable');
    const carrier = await page.getByText(/Red: [\d.]+ Hz · \d+% amplitude/).innerText();
    const [, hz, percent] = /Red: ([\d.]+) Hz · (\d+)% amplitude/.exec(carrier) ?? [];
    await page.getByRole('slider', { name: 'Jammer frequency' }).fill(hz);
    await page.getByRole('slider', { name: 'Jammer amplitude' }).fill(percent);
    await expect(verdict(page)).toContainText('Won', { timeout: 15_000 });
    await expect(verdict(page)).toContainText('Your log');
  });

  test('Signal Jammer Playable: a URL arg changes the seed and so the carrier', async ({
    page,
  }) => {
    await openStory(page, '03-minigames-signal-jammer--playable', 'seed:alpha');
    const first = await page.getByText(/Red: [\d.]+ Hz · \d+% amplitude/).innerText();
    await openStory(page, '03-minigames-signal-jammer--playable', 'seed:omega');
    const second = await page.getByText(/Red: [\d.]+ Hz · \d+% amplitude/).innerText();
    expect(second).not.toBe(first);
  });

  test('Lander Playable: Start Landing runs the clock and the flight ends with a verdict', async ({
    page,
  }) => {
    await openStory(page, '03-minigames-mining-probe-lander--playable');
    await page.getByRole('button', { name: 'Start Landing' }).click();
    await expect(page.getByRole('button', { name: 'Start Landing' })).toHaveCount(0);
    await expect(verdict(page)).toContainText(/Won|Lost/, { timeout: 90_000 });
  });

  test('Soldiering Playable: a tap swings a junction and the label follows', async ({ page }) => {
    await openStory(page, '03-minigames-soldiering--playable');
    const junction = page.getByRole('button', { name: /^Gate G1:/ });
    const before = await junction.innerText();
    await junction.click();
    await expect(junction).not.toHaveText(before);
  });

  test('Soldiering Playable: the Junctions arg sets how many gates the circuit has', async ({
    page,
  }) => {
    await openStory(page, '03-minigames-soldiering--playable', 'gateCount:6');
    await expect(page.getByRole('button', { name: /^Gate G/ })).toHaveCount(6);
  });

  test('Soldiering Playable: an untouched circuit runs out of time and says so', async ({
    page,
  }) => {
    await openStory(page, '03-minigames-soldiering--playable');
    await expect(verdict(page)).toContainText('Lost', { timeout: 40_000 });
    await expect(verdict(page)).toContainText('TIMED_OUT');
  });

  for (const id of SANDBOX_STORIES.filter((story) => story.includes('autoplay'))) {
    test(`${id}: the oracle's log wins`, async ({ page }) => {
      await openStory(page, id);
      await expect(verdict(page)).toContainText('Won');
      await expect(verdict(page)).toContainText('Oracle log');
    });
  }
});
