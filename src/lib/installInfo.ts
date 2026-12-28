import { SITE_SUBPATHS } from '@/lib/pwaManifest';

export type InstallChannel = 'evergreen' | 'dev' | 'release' | 'local';

export interface InstallInfo {
  readonly channel: InstallChannel;
  /** The channel in words, naming the release for a release build. */
  readonly channelLabel: string;
  /** The full address this build is installed from: origin plus the bundle's base path. */
  readonly address: string;
  /** The address the page was opened at, only when it belongs to another bundle than this build. */
  readonly openedAt: string | null;
}

/** The slice of `window.location` the description reads. */
export interface PageLocation {
  readonly origin: string;
  readonly pathname: string;
}

const RELEASE_BASE = /\/prod\/([^/]+)\/$/;

function channelOf(baseUrl: string): Pick<InstallInfo, 'channel' | 'channelLabel'> {
  if (baseUrl.endsWith('/dev/')) return { channel: 'dev', channelLabel: 'Development (main)' };
  const version = RELEASE_BASE.exec(baseUrl)?.[1];
  if (version) return { channel: 'release', channelLabel: `Release ${version}` };
  if (baseUrl === '/') return { channel: 'local', channelLabel: 'Local build' };
  return { channel: 'evergreen', channelLabel: 'Evergreen (newest release)' };
}

/**
 * Whether `pathname` is inside this build's own folder. The evergreen build's folder also holds
 * the other channels (`dev/`, `prod/`, `versions/`), which are different builds.
 */
function isOwnPage(baseUrl: string, channel: InstallChannel, pathname: string): boolean {
  if (!`${pathname}/`.startsWith(baseUrl)) return false;
  if (channel !== 'evergreen') return true;
  const [firstSegment = ''] = pathname.slice(baseUrl.length).split('/');
  return !SITE_SUBPATHS.includes(firstSegment);
}

/**
 * Names the build the page is running: its channel and full address, plus the address the page
 * was opened at when that belongs to a different bundle. That happens when an old service worker
 * of the evergreen build answers for `dev/` or `prod/`, and then the version shown is not the
 * one the address promises.
 */
export function describeInstall(baseUrl: string, page: PageLocation): InstallInfo {
  const { channel, channelLabel } = channelOf(baseUrl);
  return {
    channel,
    channelLabel,
    address: `${page.origin}${baseUrl}`,
    openedAt: isOwnPage(baseUrl, channel, page.pathname) ? null : `${page.origin}${page.pathname}`,
  };
}

/** `describeInstall` for the page the code runs in; server-side rendering has no page, so it sees the bundle's own root. */
export function describeRunningInstall(baseUrl: string): InstallInfo {
  if (typeof window === 'undefined')
    return describeInstall(baseUrl, { origin: '', pathname: baseUrl });
  return describeInstall(baseUrl, window.location);
}
