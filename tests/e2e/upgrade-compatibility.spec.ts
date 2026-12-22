import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { expect, test } from '@playwright/test';
import { pressDrawerTab, pressSubTab } from './helpers/drawer';
import { hudNumber } from './helpers/hud';
import { seedGameRun } from './helpers/seedIndexedDb';

interface LegacyFixture {
  readonly expected: {
    readonly credits: number;
    readonly expectedLogSubstrings: readonly string[];
  };
  readonly space_idle_db: {
    readonly state: unknown;
    readonly lastTimestampMs: number;
  };
  readonly space_idle_logs: readonly unknown[];
  readonly pybot_library_db?: readonly unknown[];
  readonly pybot_console_db?: readonly unknown[];
  readonly pybot_vmlog_db?: readonly unknown[];
  readonly desktopPrefs?: string;
}

const LEGACY_FIXTURE: LegacyFixture = JSON.parse(
  readFileSync(
    join(process.cwd(), 'src/test/legacyFixtures/pre-phase1-probes-and-autobot.json'),
    'utf8'
  )
) as LegacyFixture;

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

/**
 * Tiny real HTTP server over `dist/` on an ephemeral localhost port so Chromium and WebKit
 * both perform a genuine Service Worker byte-diff update check (which bypasses `page.route`).
 */
async function startSwUpdateServer(): Promise<{
  readonly baseUrl: string;
  readonly bumpSwVersion: () => void;
  readonly close: () => Promise<void>;
}> {
  const distDir = join(process.cwd(), 'dist');
  const basePrefix = '/space-exploration-pwa/';
  let swVersion = 1;

  const server: Server = createServer((req, res) => {
    const rawPath = (req.url ?? '/').split('?')[0];
    if (!rawPath.startsWith(basePrefix)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const rel = rawPath.slice(basePrefix.length) || 'index.html';
    const filePath = join(distDir, normalize(rel));
    if (!filePath.startsWith(distDir) || !existsSync(filePath)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const ext = extname(filePath);
    const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    if (rel === 'sw.js') {
      const body = `${readFileSync(filePath, 'utf8')}\n// e2e-sw-v${String(swVersion)}\n`;
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
      res.end(body);
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://localhost:${String(port)}${basePrefix}`,
    bumpSwVersion: () => {
      swVersion += 1;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test.describe('Upgrade compatibility & PWA update reload', () => {
  test('hydrates all 5 legacy IndexedDB stores from frozen pre-Phase-1 fixture without errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await seedGameRun(page, {
      state: LEGACY_FIXTURE.space_idle_db.state,
      lastTimestampMs: Date.now(),
      logs: LEGACY_FIXTURE.space_idle_logs,
      pybotLibrary: LEGACY_FIXTURE.pybot_library_db,
      pybotConsole: LEGACY_FIXTURE.pybot_console_db,
      pybotVmLog: LEGACY_FIXTURE.pybot_vmlog_db,
      desktopPrefs: LEGACY_FIXTURE.desktopPrefs,
    });

    await expect.poll(() => hudNumber(page, 'hud-credits')).toBe(LEGACY_FIXTURE.expected.credits);
    await expect(page.getByTestId('app-error-fallback')).toHaveCount(0);

    // Open Comms -> Log and verify legacy probe log entries render cleanly.
    await pressDrawerTab(page, 'Comms');
    await pressSubTab(page, 'Log');
    for (const substring of LEGACY_FIXTURE.expected.expectedLogSubstrings) {
      await expect(
        page.getByTestId('log-entry').filter({ hasText: substring }).first()
      ).toBeVisible();
    }

    // Open Comms -> PyBot and verify migrated library & console hydrate cleanly.
    await pressSubTab(page, 'PyBot');
    await expect(page.getByTestId('pybot-tab')).toBeVisible();
    await expect(page.getByTestId('pybot-editor-error-fallback')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('clicking Reload on PwaUpdateBanner activates the waiting SW and reloads with legacy data intact', async ({
    page,
  }) => {
    const server = await startSwUpdateServer();
    try {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      // Seed legacy save + logs on the ephemeral server's origin before booting the app.
      await page.route(`${server.baseUrl}__seed__`, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' })
      );
      await page.goto(`${server.baseUrl}__seed__`);
      await page.evaluate(
        async ({ state, lastTimestampMs, logs }) => {
          const put = (dbName: string, storeName: string, key: string, val: unknown) =>
            new Promise<void>((resolve, reject) => {
              const req = indexedDB.open(dbName, 1);
              req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(storeName)) {
                  req.result.createObjectStore(storeName);
                }
              };
              req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put(val, key);
                tx.oncomplete = () => {
                  db.close();
                  resolve();
                };
                tx.onerror = () => reject(tx.error ?? new Error('tx error'));
              };
              req.onerror = () => reject(req.error ?? new Error('open error'));
            });
          await put('space_idle_db', 'gameState', 'current_run', { state, lastTimestampMs });
          await put('space_idle_logs', 'space_idle_logs', 'ring_buffer', logs);
        },
        {
          state: LEGACY_FIXTURE.space_idle_db.state,
          lastTimestampMs: Date.now(),
          logs: LEGACY_FIXTURE.space_idle_logs,
        }
      );
      await page.unroute(`${server.baseUrl}__seed__`);

      await page.goto(server.baseUrl);
      await expect.poll(() => hudNumber(page, 'hud-credits')).toBe(LEGACY_FIXTURE.expected.credits);

      // Let v1 SW activate and take control after a reload.
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await page.reload();
      await expect
        .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
        .toBe(true);

      // Publish v2 sw.js and trigger an update check so the waiting SW triggers PwaUpdateBanner.
      server.bumpSwVersion();
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      });

      const banner = page.getByTestId('pwa-update-banner');
      await expect(banner).toBeVisible({ timeout: 10_000 });

      // Click Reload on the real update notification and verify clean reload under v2 SW.
      await Promise.all([
        page.waitForEvent('load'),
        banner.getByRole('button', { name: 'Reload' }).click(),
      ]);

      await expect.poll(() => hudNumber(page, 'hud-credits')).toBe(LEGACY_FIXTURE.expected.credits);
      await expect(page.getByTestId('pwa-update-banner')).toHaveCount(0);
      await expect(page.getByTestId('app-error-fallback')).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });
});
