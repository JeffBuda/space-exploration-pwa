import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { expect, test } from '@playwright/test';

const REPO_ROOT = process.cwd();
const DIST_DIR = join(REPO_ROOT, 'dist');
const BASE_PREFIX = '/space-exploration-pwa/';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let server: Server | null = null;
let serverOrigin = '';

function ensureCombinedDist(): void {
  const gameIndex = join(DIST_DIR, 'index.html');
  const ideIndex = join(DIST_DIR, 'pybot-ide', 'index.html');
  if (!existsSync(gameIndex)) {
    execFileSync('npm', ['run', 'build'], { cwd: REPO_ROOT, stdio: 'pipe' });
    execFileSync('npm', ['run', 'pybot-ide:build'], { cwd: REPO_ROOT, stdio: 'pipe' });
  } else if (!existsSync(ideIndex)) {
    execFileSync('npm', ['run', 'pybot-ide:build'], { cwd: REPO_ROOT, stdio: 'pipe' });
  }
}

function resolveStaticPath(urlPath: string): string | null {
  if (!urlPath.startsWith(BASE_PREFIX)) {
    return null;
  }
  const relative = urlPath.slice(BASE_PREFIX.length);
  const candidate = relative === '' || relative.endsWith('/') ? `${relative}index.html` : relative;
  const fullPath = normalize(join(DIST_DIR, candidate));
  if (!fullPath.startsWith(DIST_DIR)) {
    return null;
  }
  return fullPath;
}

async function startStaticServer(): Promise<{
  readonly instance: Server;
  readonly origin: string;
}> {
  const instance = createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const cleanPath = rawUrl.split('?')[0] ?? '/';
    const targetPath = resolveStaticPath(cleanPath);
    if (targetPath === null || !existsSync(targetPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const contentType = MIME_TYPES[extname(targetPath)] ?? 'application/octet-stream';
    readFile(targetPath)
      .then((body) => {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(body);
      })
      .catch(() => {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Read error');
      });
  });

  await new Promise<void>((resolve, reject) => {
    instance.once('error', reject);
    instance.listen(0, '127.0.0.1', () => {
      resolve();
    });
  });
  const address = instance.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Could not determine static server port');
  }
  return { instance, origin: `http://127.0.0.1:${address.port}` };
}

test.describe('PyBotIDE deployed path under mobile game service worker', () => {
  test.beforeAll(async () => {
    ensureCombinedDist();
    const started = await startStaticServer();
    server = started.instance;
    serverOrigin = started.origin;
  });

  test.afterAll(async () => {
    const current = server;
    server = null;
    if (current !== null) {
      await new Promise<void>((resolve) => {
        current.close(() => {
          resolve();
        });
      });
    }
  });

  test('game service worker does not hijack /space-exploration-pwa/pybot-ide/', async ({
    page,
  }) => {
    await page.goto(`${serverOrigin}${BASE_PREFIX}`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });

    await page.goto(`${serverOrigin}${BASE_PREFIX}pybot-ide/`);
    await expect(page).toHaveTitle(/PyBotIDE/);
    await expect(page.getByRole('heading', { name: 'PyBotIDE' })).toBeVisible();
    await expect(page.locator('.cm-content')).toBeVisible();
  });
});
