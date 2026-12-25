// What one deliverable bundle is, shared by the build, the check and the assembler.
//
// A bundle is the game plus the other parts built from the same commit, served under one base
// path with one storage namespace:
//
//   <base>index.html, sw.js, manifest.webmanifest   the game (the only part with a service worker)
//   <base>storybook/  <base>pybot-ide/  <base>pybot-docs/
//   <base>bundle.json                                 which build this is

/** Files and folders that must exist in every bundle. */
export const REQUIRED_FILES = [
  'index.html',
  'sw.js',
  'manifest.webmanifest',
  'bundle.json',
  'storybook/index.html',
  'pybot-ide/index.html',
  'pybot-docs/index.html',
];

/** Parts built after the game; the game's service worker must never precache them. */
export const SEPARATE_PARTS = ['storybook', 'pybot-ide', 'pybot-docs'];

/** Top-level names the assembler owns in the published site, so a bundle may not contain them. */
export const RESERVED_TOP_LEVEL = ['dev', 'prod', 'versions', 'versions.json'];

export const CHANNELS = ['dev', 'evergreen', 'snapshot'];

/** Release snapshots kept under `prod/`; older ones drop out on the next deploy. */
export const RETAINED_SNAPSHOTS = 10;

/** GitHub Pages publishes at most 1 GB; stay clear of it. */
export const MAX_SITE_BYTES = 800 * 1024 * 1024;

/** Release tags the pipeline accepts: `v1.2.3` or `v1.2.3-rc.1`. */
export const RELEASE_TAG = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)$/;

export const bundleAssetName = (version, variant) => `bundle-${version}-${variant}.zip`;

/** Storage namespace of a bundle: none for evergreen (original store names), else per channel. */
export function storageNamespace(channel, version) {
  if (channel === 'dev') return 'dev';
  if (channel === 'snapshot') return `v${version}`;
  return '';
}

/** Base path of a bundle under the site base (`/<repo>/`). */
export function bundleBase(siteBase, channel, version) {
  if (channel === 'dev') return `${siteBase}dev/`;
  if (channel === 'snapshot') return `${siteBase}prod/${version}/`;
  return siteBase;
}
