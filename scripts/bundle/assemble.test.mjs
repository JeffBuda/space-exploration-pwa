import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assembleSite } from './assemble.mjs';
import { writeBundle } from './fixtures.mjs';

const NOW = new Date('2026-12-25T09:00:00.000Z');
let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'bundle-assemble-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const at = (...parts) => join(root, ...parts);

function stage({ snapshots = [], evergreen = { channel: 'evergreen', version: '1.2.0' } } = {}) {
  writeBundle(at('evergreen'), { meta: { source: 'release' }, ...evergreen });
  writeBundle(at('dev'), { channel: 'dev', version: 'dev' });
  snapshots.forEach(({ version, releasedAt, extra }) => {
    writeBundle(at('snapshots', version), {
      channel: 'snapshot',
      version,
      extra,
      meta: { releasedAt },
    });
  });
}

const assemble = (options = {}) =>
  assembleSite({
    evergreen: at('evergreen'),
    dev: at('dev'),
    snapshots: at('snapshots'),
    out: at('site'),
    now: NOW,
    ...options,
  });

describe('assembleSite', () => {
  it('places the evergreen bundle at the root, dev under dev/ and snapshots under prod/', () => {
    stage({
      snapshots: [
        { version: '1.2.0', releasedAt: '2026-12-21T00:00:00Z' },
        { version: '1.1.0', releasedAt: '2026-12-11T00:00:00Z' },
      ],
    });
    assemble();
    for (const file of [
      'index.html',
      'storybook/index.html',
      'dev/pybot-ide/index.html',
      'prod/1.2.0/pybot-docs/index.html',
      'prod/1.1.0/sw.js',
      'versions/index.html',
      'versions.json',
    ]) {
      expect(existsSync(at('site', file)), file).toBe(true);
    }
    const index = JSON.parse(readFileSync(at('site', 'versions.json'), 'utf8'));
    expect(index.releases.map((release) => release.version)).toEqual(['1.2.0', '1.1.0']);
    expect(index.generatedAt).toBe(NOW.toISOString());
  });

  it('sends /prod/ to the version switcher', () => {
    stage();
    assemble();
    expect(readFileSync(at('site', 'prod', 'index.html'), 'utf8')).toContain('url=../versions/');
  });

  it('drops the oldest snapshots beyond the retention count', () => {
    stage({
      snapshots: ['1.0.1', '1.0.2', '1.0.3'].map((version, day) => ({
        version,
        releasedAt: `2026-12-0${day + 1}T00:00:00Z`,
      })),
    });
    const model = assemble({ keep: 2 });
    expect(model.releases.map((release) => release.version)).toEqual(['1.0.3', '1.0.2']);
    expect(existsSync(at('site', 'prod', '1.0.1'))).toBe(false);
  });

  it('publishes without snapshots', () => {
    stage();
    expect(assemble().releases).toEqual([]);
    expect(existsSync(at('site', 'prod'))).toBe(true);
  });

  it('replaces an earlier site in the output folder', () => {
    stage();
    assemble();
    assemble();
    expect(existsSync(at('site', 'index.html'))).toBe(true);
  });

  it('rejects a bundle of the wrong channel', () => {
    stage();
    writeBundle(at('snapshots', '1.0.0'), { channel: 'dev', version: 'dev' });
    expect(() => assemble()).toThrow(/is a dev bundle, expected snapshot/);
  });

  it('rejects a bundle that fails its checks', () => {
    stage({
      snapshots: [
        {
          version: '1.0.0',
          releasedAt: '2026-12-01T00:00:00Z',
          extra: { 'storybook/a.js': 'go("/space-exploration-pwa/prod/0.9.0/")' },
        },
      ],
    });
    expect(() => assemble()).toThrow(/bundle checks failed[\s\S]*storybook\/a\.js/);
  });
});
