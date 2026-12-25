import { mkdtempSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkBundle } from './check.mjs';
import { SITE_BASE, writeBundle } from './fixtures.mjs';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bundle-check-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const check = (base) => checkBundle(dir, { base, siteBase: SITE_BASE });

describe('checkBundle', () => {
  it('accepts a complete evergreen bundle at the site base', () => {
    const base = writeBundle(dir, { channel: 'evergreen', version: '1.2.0' });
    expect(check(base)).toEqual([]);
  });

  it('accepts a complete snapshot bundle at its nested base', () => {
    const base = writeBundle(dir, { channel: 'snapshot', version: '1.2.0' });
    expect(base).toBe('/space-exploration-pwa/prod/1.2.0/');
    expect(check(base)).toEqual([]);
  });

  it('reports a missing directory', () => {
    expect(checkBundle(join(dir, 'nope'), { base: '/', siteBase: '/' })).toHaveLength(1);
  });

  it('reports each missing required file', () => {
    const base = writeBundle(dir, { channel: 'dev', version: 'dev' });
    unlinkSync(join(dir, 'pybot-ide', 'index.html'));
    unlinkSync(join(dir, 'sw.js'));
    expect(check(base)).toEqual(['missing sw.js', 'missing pybot-ide/index.html']);
  });

  it('reports a manifest scoped to another base', () => {
    const base = writeBundle(dir, {
      channel: 'dev',
      version: 'dev',
      extra: {
        'manifest.webmanifest': JSON.stringify({ scope: SITE_BASE, start_url: SITE_BASE }),
      },
    });
    expect(check(base)).toEqual(
      expect.arrayContaining([
        `manifest scope is ${SITE_BASE}, expected ${base}`,
        `manifest start_url is ${SITE_BASE}, expected ${base}`,
      ])
    );
  });

  it('reports bundle.json for another base, channel or without fields', () => {
    const base = writeBundle(dir, {
      channel: 'dev',
      version: 'dev',
      meta: { base: SITE_BASE, channel: 'weird', sha: '' },
    });
    expect(check(base)).toEqual(
      expect.arrayContaining([
        `bundle.json base is ${SITE_BASE}, expected ${base}`,
        'bundle.json channel weird is unknown',
        'bundle.json lacks sha',
      ])
    );
  });

  it('reports invalid JSON in the manifest and in bundle.json', () => {
    const base = writeBundle(dir, {
      channel: 'dev',
      version: 'dev',
      extra: { 'manifest.webmanifest': '{', 'bundle.json': '{' },
    });
    expect(check(base).map((problem) => problem.split(' is not valid')[0])).toEqual([
      'bundle.json',
      'manifest.webmanifest',
    ]);
  });

  it('reports a service worker that precaches another part of the bundle', () => {
    const base = writeBundle(dir, {
      channel: 'dev',
      version: 'dev',
      extra: { 'sw.js': 'precacheAndRoute([{url:"storybook/index.html",revision:"1"}])' },
    });
    expect(check(base)).toEqual([
      'sw.js precaches storybook/; build the game first, then add the other parts',
    ]);
  });

  it('reports reserved site paths inside a bundle', () => {
    const base = writeBundle(dir, {
      channel: 'evergreen',
      version: '1.0.0',
      extra: { 'dev/index.html': 'x', 'versions.json': '{}' },
    });
    expect(check(base)).toEqual([
      'bundle contains the reserved path dev',
      'bundle contains the reserved path versions.json',
    ]);
  });

  it('reports index.html links that leave the base', () => {
    const base = writeBundle(dir, {
      channel: 'dev',
      version: 'dev',
      extra: {
        'index.html': '<link href="/assets/app.css"><script src="/space-exploration-pwa/dev/a.js">',
      },
    });
    expect(check(base)).toEqual([`index.html links /assets/app.css outside ${base}`]);
  });

  it('reports a nested bundle that links another version of the site', () => {
    const base = writeBundle(dir, {
      channel: 'snapshot',
      version: '1.2.0',
      extra: { 'pybot-docs/index.html': '<a href="/space-exploration-pwa/pybot-ide/">IDE</a>' },
    });
    expect(check(base)).toEqual([
      'pybot-docs/index.html mentions /space-exploration-pwa/pybot-ide/">IDE</a> outside /space-exploration-pwa/prod/1.2.0/',
    ]);
  });

  it('reports a link into a sibling version, and accepts links inside its own base', () => {
    const base = writeBundle(dir, {
      channel: 'snapshot',
      version: '1.2.0',
      extra: {
        'storybook/a.js': 'go("/space-exploration-pwa/prod/1.1.0/")',
        'storybook/b.js': `go("${'/space-exploration-pwa/prod/1.2.0/'}x")`,
      },
    });
    expect(check(base)).toHaveLength(1);
  });

  it('does not scan the evergreen bundle for its own base', () => {
    const base = writeBundle(dir, {
      channel: 'evergreen',
      version: '1.2.0',
      extra: { 'pybot-docs/index.html': '<a href="/space-exploration-pwa/pybot-ide/">IDE</a>' },
    });
    expect(check(base)).toEqual([]);
  });
});

describe('checkBundle storage namespace', () => {
  it('reports each part that was built without the namespace', () => {
    const base = writeBundle(dir, {
      channel: 'snapshot',
      version: '1.2.0',
      extra: {
        'assets/app.js': 'open("space_idle_db")',
        'pybot-ide/assets/app.js': 'open("pybot-ide")',
        'storybook/assets/app.js': 'open("prefs", "v1.1.0")',
      },
    });
    expect(check(base)).toEqual([
      'game was built without the storage namespace v1.2.0',
      'pybot-ide was built without the storage namespace v1.2.0',
      'storybook was built without the storage namespace v1.2.0',
    ]);
  });

  it('reports a parts folder that is missing', () => {
    const base = writeBundle(dir, { channel: 'dev', version: 'dev' });
    rmSync(join(dir, 'pybot-ide', 'assets'), { recursive: true });
    expect(check(base)).toEqual(['pybot-ide was built without the storage namespace dev']);
  });

  it('reports a bundle.json namespace that is not the channel namespace', () => {
    const base = writeBundle(dir, { channel: 'dev', version: 'dev', meta: { storageNs: '' } });
    expect(check(base)).toEqual(['bundle.json storageNs is "", expected "dev"']);
  });

  it('expects no namespace in the evergreen bundle', () => {
    const base = writeBundle(dir, { channel: 'evergreen', version: '1.2.0' });
    expect(check(base)).toEqual([]);
    const meta = { storageNs: 'dev' };
    rmSync(dir, { recursive: true, force: true });
    const nested = writeBundle(dir, { channel: 'evergreen', version: '1.2.0', meta });
    expect(check(nested)).toEqual(['bundle.json storageNs is "dev", expected ""']);
  });
});
