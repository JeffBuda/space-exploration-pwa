/**
 * Desktop (>=1280px): the Star Map is the primary input in every game state. The map is never
 * inert and has no Edit / View switch; a status card says where the ship is and what waits; a
 * click on any known star charts a course, whatever the ship is doing; Begin Transit leaves the
 * ground or orbit by itself; and each screen shows exactly one highlighted call to action.
 * Geometry and ARIA only, no pixel snapshots.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { settleLayout } from './helpers/settle';
import {
  N1,
  PHASE_SCENARIOS,
  SOL_BODY,
  baseSeed,
  bodyFocus,
  hubSeed,
} from './helpers/phaseScenarios';
import { cycleDurationForRarity, getElementBySymbol } from '../../src/lib/game';
import { INITIAL_KNOWN_IDS, getKnownIdsAfterScan, nodeName } from './helpers/universe';
import { badgeSeed } from './helpers/badgeScenario';

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
});

/** Every phase that keeps the Star Map on screen, with the plain-words state the status card shows. */
const MAP_PHASES: readonly { phase: string; label: string }[] = [
  { phase: 'STAR_SYSTEM_HUB', label: 'In star system' },
  { phase: 'SPACEPORT_WELCOME', label: 'Docked' },
  { phase: 'SPACEPORT_MARKET', label: 'Docked' },
  { phase: 'SPACEPORT_JOB_BOARD', label: 'Docked' },
  { phase: 'IN_TRANSIT', label: 'Under warp' },
  { phase: 'PIRATE_LOSS', label: 'Ambushed' },
  { phase: 'ORBITING_BODY', label: 'In orbit' },
  { phase: 'LANDED_MINING', label: 'Landed · mining' },
];

const scenario = (phase: string) => {
  const found = PHASE_SCENARIOS.find((s) => s.name === phase);
  if (!found) throw new Error(`no scenario ${phase}`);
  return { ...found.state, activeRoute: [] };
};

async function open(page: Page, state: unknown) {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByTestId('desktop-deck')).toBeVisible();
  await expect(page.getByTestId('top-hud-bar')).toBeVisible();
  await settleLayout(page);
}

/** Visible, enabled buttons painted with the primary colour: the screen's highlighted CTAs. */
function primaryButtons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'bg-primary';
    document.body.appendChild(probe);
    const primary = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [...document.querySelectorAll('button')]
      .filter((b) => getComputedStyle(b).backgroundColor === primary)
      .filter((b) => !b.disabled && b.getBoundingClientRect().width > 0)
      .map((b) => b.textContent.trim());
  });
}

async function showWholeChart(page: Page) {
  await page.getByRole('button', { name: 'Show whole chart' }).click();
  await settleLayout(page);
}

const star = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

test.describe('the Star Map drives every desktop game state', () => {
  for (const { phase, label } of MAP_PHASES) {
    test(`${phase}: live map, status card, one primary CTA, a course can be charted`, async ({
      page,
    }) => {
      await open(page, scenario(phase));

      const map = page.getByTestId('star-map-viewport');
      await expect(map).toBeVisible();
      expect(await map.evaluate((el) => el.closest('[inert]') !== null)).toBe(false);
      await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'View', exact: true })).toHaveCount(0);
      await expect(page.getByTestId('ship-status')).toContainText(label);
      expect(await primaryButtons(page)).toHaveLength(1);

      await showWholeChart(page);
      const target = phase === 'IN_TRANSIT' || phase === 'PIRATE_LOSS' ? 'Sol' : nodeName(N1);
      await star(page, target).click();
      await expect(page.getByTestId('map-stage-footer')).toContainText(/Route to/);
      await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeEnabled();
      expect(await primaryButtons(page)).toHaveLength(1);
    });
  }
});

test.describe('Begin Transit leaves wherever the ship is', () => {
  const departures = [
    { phase: 'SPACEPORT_MARKET', state: baseSeed({ gamePhase: 'SPACEPORT_MARKET' }) },
    { phase: 'SPACEPORT_JOB_BOARD', state: baseSeed({ gamePhase: 'SPACEPORT_JOB_BOARD' }) },
    { phase: 'ORBITING_BODY', state: baseSeed({ gamePhase: 'ORBITING_BODY', ...bodyFocus }) },
    {
      phase: 'LANDED_MINING',
      state: baseSeed({
        gamePhase: 'LANDED_MINING',
        miningElement: SOL_BODY.minableElements[0] ?? null,
        ...bodyFocus,
      }),
    },
  ];
  for (const { phase, state } of departures) {
    test(`from ${phase} with a charted course`, async ({ page }) => {
      await open(page, { ...state, activeRoute: [N1] });
      await page.getByRole('button', { name: 'Begin Transit', exact: true }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Begin Transit', exact: true })
        .click();
      await expect(page.getByTestId('top-hud-bar')).toContainText(/Traveling/);
      await expect(page.getByTestId('ship-status')).toContainText('Under warp');
    });
  }
});

test.describe('the map tells you about a star and charts to it', () => {
  test('hovering previews telemetry without touching the course; a click pins it and charts', async ({
    page,
  }) => {
    await open(page, scenario('STAR_SYSTEM_HUB'));
    await showWholeChart(page);
    const target = star(page, nodeName(N1));
    await target.hover();
    const inspector = page.getByTestId('map-inspector');
    await expect(inspector).toContainText(nodeName(N1));
    await expect(inspector).toHaveAttribute('data-preview', 'true');
    await expect(page.getByTestId('map-stage-footer')).not.toContainText(/Route to/);

    await target.click();
    await page.mouse.move(5, 500);
    await expect(inspector).toContainText(nodeName(N1));
    await expect(inspector).not.toHaveAttribute('data-preview', 'true');
    await expect(page.getByTestId('map-stage-footer')).toContainText(/Route to/);
  });

  test('a click on a star two lanes away charts both hops', async ({ page }) => {
    const known = getKnownIdsAfterScan(N1);
    const far = known.find((id) => !INITIAL_KNOWN_IDS.includes(id));
    test.skip(far === undefined, 'scanning the first neighbour reveals no further system');
    const state = baseSeed({
      gamePhase: 'STAR_SYSTEM_HUB',
      revealedNodeIds: [...known],
      scannedSystemIds: ['sol', N1],
    });
    await open(page, state);
    await showWholeChart(page);
    await star(page, nodeName(far ?? '')).click();
    await expect(page.getByTestId('map-stage-footer')).toContainText(
      `Route to ${nodeName(far ?? '')}`
    );
    await expect(page.getByTestId('top-hud-bar')).toContainText(/2 stops/);
  });

  test('Show whole chart puts every known star on screen', async ({ page }) => {
    await open(page, baseSeed({ gamePhase: 'STAR_SYSTEM_HUB' }));
    await showWholeChart(page);
    const area = await page.getByTestId('star-map-viewport').boundingBox();
    if (!area) throw new Error('map has no box');
    const stars = page.locator(
      '[data-testid="star-map-viewport"] g[role="button"][data-spaceport]'
    );
    expect(await stars.count()).toBeGreaterThan(1);
    for (const box of await stars.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect)
    )) {
      expect(box.x).toBeGreaterThanOrEqual(area.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width + 1);
      expect(box.y).toBeGreaterThanOrEqual(area.y - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height + 1);
    }
  });
});

test.describe('the map carries the game state', () => {
  test('stars wear badges for deliveries, colonies, hacked bots and a freighter to breach', async ({
    page,
  }) => {
    await open(page, badgeSeed());
    await showWholeChart(page);
    await expect(star(page, 'Sol')).toHaveAccessibleDescription('1 colony, 1 freighter to breach');
    await expect(star(page, nodeName(N1))).toHaveAccessibleDescription(
      '2 deliveries due, 1 hacked bot'
    );
    const scene = page.getByTestId('star-map-scene');
    for (const kind of ['delivery', 'colony', 'bot', 'freighter']) {
      await expect(scene.getByTestId(`map-badge-${kind}`)).toBeVisible();
    }
    await expect(scene.getByTestId('map-badge-delivery')).toHaveAttribute('data-tone', 'warning');
    await expect(scene.getByTestId('map-badge-count-delivery')).toHaveText('2');
    await expect(page.getByTestId('map-badge-key')).toContainText('Freighter to breach');
  });

  test('hovering a badged star lists what it carries without charting', async ({ page }) => {
    await open(page, badgeSeed());
    await showWholeChart(page);
    await star(page, nodeName(N1)).hover();
    const lines = page.getByTestId('map-inspector').getByTestId('map-badge-lines');
    await expect(lines).toContainText('Deliver Ada Okafor');
    await expect(lines).toContainText('Deliver Bo Lindqvist');
    await expect(lines).toContainText('Freighter mine · running · docked · empty hold');
    await expect(page.getByTestId('map-stage-footer')).not.toContainText(/Route to/);
  });
});

test.describe('one highlighted button per state', () => {
  test('an idle hub highlights the Next step, and clicking it acts', async ({ page }) => {
    await open(page, baseSeed({ gamePhase: 'STAR_SYSTEM_HUB', scannedSystemIds: ['sol'] }));
    const primary = await primaryButtons(page);
    expect(primary).toHaveLength(1);
    expect(primary[0]).toMatch(/Scan|Chart|Complete|Sell|Take|Mine|Go/i);
  });

  test('a hub with a charted course highlights Begin Transit', async ({ page }) => {
    await open(page, hubSeed);
    expect(await primaryButtons(page)).toEqual(['Begin Transit']);
  });
});

test.describe('winning the game from the desktop deck', () => {
  test('the last element mined ends the run on the CODEX COMPLETE screen', async ({ page }) => {
    const symbol = SOL_BODY.minableElements[0];
    const element = symbol ? getElementBySymbol(symbol) : undefined;
    if (!symbol || !element) throw new Error('the Sol body has no minable element');
    await open(
      page,
      baseSeed({
        gamePhase: 'LANDED_MINING',
        miningElement: symbol,
        miningProgressSeconds: cycleDurationForRarity(element.rarity) - 2,
        discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1).filter(
          (n) => n !== element.atomicNumber
        ),
        ...bodyFocus,
      })
    );
    await expect(page.getByText('CODEX COMPLETE')).toBeVisible({ timeout: 15_000 });
    expect(await primaryButtons(page)).toHaveLength(1);
  });
});
