// Test helper: writes a small but valid bundle to disk.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bundleBase, storageNamespace } from './bundleSpec.mjs';

export const SITE_BASE = '/space-exploration-pwa/';

function write(dir, file, content) {
  const full = join(dir, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** Writes a valid bundle for `channel` under `dir`; `extra` adds or replaces files. */
export function writeBundle(dir, { channel, version, extra = {}, meta = {} }) {
  const base = bundleBase(SITE_BASE, channel, version);
  const ns = storageNamespace(channel, version);
  write(dir, 'index.html', `<script src="${base}assets/app.js"></script>`);
  write(
    dir,
    'sw.js',
    'precacheAndRoute([{url:"index.html",revision:"1"},{url:"assets/app.js",revision:null}])'
  );
  write(
    dir,
    'manifest.webmanifest',
    JSON.stringify({ scope: base, start_url: base, theme_color: '#0a0d1a' })
  );
  write(dir, 'assets/app.js', `open("space_idle_db", "${ns}")`);
  write(dir, 'pybot-ide/assets/app.js', `open("pybot-ide", "${ns}")`);
  write(dir, 'storybook/assets/app.js', `open("prefs", "${ns}")`);
  write(dir, 'storybook/index.html', '<html>storybook</html>');
  write(dir, 'pybot-ide/index.html', '<html>ide</html>');
  write(dir, 'pybot-docs/index.html', '<html>docs</html>');
  write(
    dir,
    'bundle.json',
    JSON.stringify({
      schema: 1,
      channel,
      source: channel === 'dev' ? 'main' : 'release',
      version,
      sha: 'abcdef1234567890',
      builtAt: '2026-12-24T10:00:00.000Z',
      base,
      storageNs: ns,
      prerelease: false,
      ...meta,
    })
  );
  for (const [file, content] of Object.entries(extra)) write(dir, file, content);
  return base;
}
