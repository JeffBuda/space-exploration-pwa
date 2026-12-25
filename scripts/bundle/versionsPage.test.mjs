import { describe, expect, it } from 'vitest';
import { buildVersionsModel, renderVersionsPage } from './versionsPage.mjs';

const dev = { sha: 'dddddddddd', builtAt: '2026-12-25T08:00:00.000Z' };
const snapshot = (version, extra = {}) => ({
  version,
  sha: `${version.replace(/\D/g, '')}aaaaaaaa`,
  builtAt: '2026-12-20T08:00:00.000Z',
  releasedAt: '2026-12-21T08:00:00.000Z',
  ...extra,
});

const model = (evergreen, snapshots) =>
  buildVersionsModel({ evergreen, dev, snapshots, generatedAt: '2026-12-25T09:00:00.000Z' });

const RELEASED = {
  version: '1.2.0',
  source: 'release',
  sha: '1200aaaaaaaa',
  builtAt: '2026-12-21T08:00:00.000Z',
};

describe('buildVersionsModel', () => {
  it('marks the evergreen release as latest', () => {
    const { releases } = model(RELEASED, [
      snapshot('1.2.0'),
      snapshot('1.1.0', { prerelease: true }),
    ]);
    expect(
      releases.map((release) => [release.version, release.latest, release.prerelease])
    ).toEqual([
      ['1.2.0', true, false],
      ['1.1.0', false, true],
    ]);
    expect(releases[0].path).toBe('prod/1.2.0/');
  });

  it('marks nothing as latest while evergreen follows main', () => {
    const evergreen = { ...RELEASED, version: 'main-abc1234', source: 'main' };
    expect(model(evergreen, [snapshot('1.2.0')]).releases[0].latest).toBe(false);
  });

  it('falls back to the build time when a release has no release time', () => {
    const { releases } = model(RELEASED, [snapshot('1.2.0', { releasedAt: undefined })]);
    expect(releases[0].releasedAt).toBe('2026-12-20T08:00:00.000Z');
  });
});

describe('renderVersionsPage', () => {
  const render = (evergreen, snapshots) =>
    renderVersionsPage(model(evergreen, snapshots), { themeColor: '#0a0d1a' });

  it('links every part of every version relative to the versions page', () => {
    const html = render(RELEASED, [snapshot('1.2.0'), snapshot('1.1.0')]);
    for (const href of ['../', '../storybook/', '../pybot-ide/', '../pybot-docs/']) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).toContain('href="../prod/1.1.0/pybot-docs/"');
    expect(html).toContain('href="../dev/storybook/"');
    expect(html).toContain('href="../versions.json"');
    expect(html).not.toContain('space-exploration-pwa');
  });

  it('presents the latest release and the unreleased main build', () => {
    const html = render(RELEASED, [snapshot('1.2.0')]);
    expect(html).toContain('v1.2.0<span class="badge">Latest</span>');
    expect(html).toContain('built from 1200aaa');
    expect(html).toContain('Unreleased');
    expect(html).toContain('built from ddddddd on 2026-12-25');
  });

  it('says so while evergreen follows main and no release exists', () => {
    const html = render({ ...RELEASED, version: 'main-abc1234', source: 'main' }, []);
    expect(html).toContain('Follows main');
    expect(html).toContain('No release yet');
    expect(html).toContain('No releases yet.');
  });

  it('labels prereleases', () => {
    expect(render(RELEASED, [snapshot('1.3.0-rc.1', { prerelease: true })])).toContain(
      'Prerelease'
    );
  });

  it('escapes values it prints and uses the theme color', () => {
    const html = renderVersionsPage(model(RELEASED, [snapshot('1.0.0-<b>"x"</b>')]), {
      themeColor: '#123456',
    });
    expect(html).not.toContain('<b>');
    expect(html).toContain('&#60;b&#62;');
    expect(html).toContain('--bg:#123456');
    expect(html).toContain('<meta name="theme-color" content="#123456">');
  });
});
