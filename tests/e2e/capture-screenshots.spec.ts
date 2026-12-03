import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';

test.use({ baseURL: 'http://localhost:4173/space-exploration-pwa/' });

const OUT_DIR = 'artifacts/pr-screenshots';

function attachErrorTracking(page: Page): { pageErrors: string[]; consoleErrors: string[] } {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { pageErrors, consoleErrors };
}

async function assertQuiet(
  pageErrors: string[],
  consoleErrors: string[],
  where: string
): Promise<void> {
  expect(pageErrors, `page JS errors during ${where}: ${pageErrors.join('; ')}`).toEqual([]);
  expect(consoleErrors, `console errors during ${where}: ${consoleErrors.join('; ')}`).toEqual([]);
}

const hubSeed = {
  credits: 100,
  currentEnergy: 100,
  maxEnergy: 100,
  cargo: {},
  discoveredElementIds: [],
  endlessMode: false,
  currentLocationId: 'sol',
  lastSpaceportSystemId: 'sol',
  activeRoute: ['proxima'],
  activeHop: null,
  selectedBodyId: null,
  scannedBodyIds: [],
  miningElement: null,
  ambushTriggeredThisLeg: false,
  routeSlots: {},
  systemMenuOpen: false,
  debugConsoleOpen: false,
};

const scenarios: Array<{
  name: string;
  file: string;
  state: unknown;
  /** Playwright locator string to wait for before screenshotting. */
  waitFor: string;
}> = [
  {
    name: '01 star-system-hub',
    file: '01-star-system-hub.png',
    state: { ...hubSeed, gamePhase: 'STAR_SYSTEM_HUB' },
    waitFor: 'role=heading[name="Sol"]',
  },
  {
    name: '02 spaceport-market',
    file: '02-spaceport-market.png',
    state: { ...hubSeed, gamePhase: 'SPACEPORT_MARKET' },
    waitFor: 'text=/^Bid \\d+ CR$/',
  },
  {
    name: '03 in-transit',
    file: '03-in-transit.png',
    state: {
      ...hubSeed,
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 300, energyCost: 42 },
    },
    waitFor: 'text=Warp progress',
  },
  {
    name: '04 orbiting-body',
    file: '04-orbiting-body.png',
    state: {
      ...hubSeed,
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    },
    waitFor: 'text=Safe',
  },
  {
    name: '05 landed-mining',
    file: '05-landed-mining.png',
    state: {
      ...hubSeed,
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
      miningElement: 'H',
    },
    waitFor: 'text=Element to Mine',
  },
];

for (const scenario of scenarios) {
  test(`captures ${scenario.name}`, async ({ page }) => {
    const tracked = attachErrorTracking(page);
    await seedGameRun(page, { state: scenario.state, lastTimestampMs: Date.now() });
    await expect(page.locator(scenario.waitFor)).toBeVisible();
    await page.screenshot({ fullPage: true, path: `${OUT_DIR}/${scenario.file}` });
    await assertQuiet(tracked.pageErrors, tracked.consoleErrors, scenario.name);
  });
}
