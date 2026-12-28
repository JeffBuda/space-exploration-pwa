import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeInstall, describeRunningInstall } from './installInfo';

const ORIGIN = 'https://example.github.io';
const SITE = '/space-exploration-pwa/';

describe('describeInstall', () => {
  it('names the evergreen build and its full address', () => {
    expect(describeInstall(SITE, { origin: ORIGIN, pathname: SITE })).toEqual({
      channel: 'evergreen',
      channelLabel: 'Evergreen (newest release)',
      address: 'https://example.github.io/space-exploration-pwa/',
      openedAt: null,
    });
  });

  it('names the development build', () => {
    const info = describeInstall(`${SITE}dev/`, { origin: ORIGIN, pathname: `${SITE}dev/` });
    expect(info).toMatchObject({
      channel: 'dev',
      channelLabel: 'Development (main)',
      address: 'https://example.github.io/space-exploration-pwa/dev/',
      openedAt: null,
    });
  });

  it('names a release snapshot by its version', () => {
    const info = describeInstall(`${SITE}prod/1.0.1/`, {
      origin: ORIGIN,
      pathname: `${SITE}prod/1.0.1/`,
    });
    expect(info).toMatchObject({ channel: 'release', channelLabel: 'Release 1.0.1' });
  });

  it('calls a build served from the root a local build', () => {
    const info = describeInstall('/', { origin: 'http://localhost:5173', pathname: '/' });
    expect(info).toMatchObject({ channel: 'local', address: 'http://localhost:5173/' });
    expect(info.openedAt).toBeNull();
  });

  it('accepts deeper pages of the same bundle and a path without its trailing slash', () => {
    expect(
      describeInstall(`${SITE}dev/`, { origin: ORIGIN, pathname: `${SITE}dev/storybook/` }).openedAt
    ).toBeNull();
    expect(
      describeInstall(`${SITE}dev/`, { origin: ORIGIN, pathname: `${SITE}dev` }).openedAt
    ).toBeNull();
    expect(
      describeInstall(SITE, { origin: ORIGIN, pathname: '/space-exploration-pwa' }).openedAt
    ).toBeNull();
  });

  it.each(['dev/', 'prod/1.0.1/', 'versions/', 'dev'])(
    'flags the evergreen code running at the other channel address %s',
    (subpath) => {
      const info = describeInstall(SITE, { origin: ORIGIN, pathname: `${SITE}${subpath}` });
      expect(info.channel).toBe('evergreen');
      expect(info.openedAt).toBe(`${ORIGIN}${SITE}${subpath}`);
    }
  );

  it('flags a page outside the build folder', () => {
    const info = describeInstall(`${SITE}dev/`, { origin: ORIGIN, pathname: SITE });
    expect(info.openedAt).toBe(`${ORIGIN}${SITE}`);
  });
});

describe('describeRunningInstall', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the address of the page the code runs in', () => {
    vi.stubGlobal('window', { location: { origin: ORIGIN, pathname: `${SITE}dev/` } });
    expect(describeRunningInstall(`${SITE}dev/`)).toMatchObject({
      channel: 'dev',
      address: 'https://example.github.io/space-exploration-pwa/dev/',
      openedAt: null,
    });
  });

  it('has no page to read when rendering on a server, and sees the bundle root', () => {
    expect(typeof window).toBe('undefined');
    expect(describeRunningInstall(`${SITE}dev/`)).toMatchObject({ channel: 'dev', openedAt: null });
  });
});
