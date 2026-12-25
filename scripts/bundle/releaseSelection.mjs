// Picks which GitHub Releases the site publishes.
//
//   gh api "repos/<owner>/<repo>/releases?per_page=50" | node scripts/bundle/releaseSelection.mjs
//
// prints {"evergreenTag": "v1.2.0" | null, "snapshotTags": ["v1.2.0", ...]} from the REST
// releases list. A release whose bundle zips were never uploaded (its release workflow failed)
// is skipped, so one broken release cannot break every later deploy.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { RELEASE_TAG, RETAINED_SNAPSHOTS, bundleAssetName } from './bundleSpec.mjs';

const byNewest = (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at);

function hasAsset(release, variant) {
  const version = RELEASE_TAG.exec(release.tag_name)?.[1];
  if (version === undefined) return false;
  const expected = bundleAssetName(version, variant);
  return release.assets.some((asset) => asset.name === expected);
}

export function selectReleases(releases, keep = RETAINED_SNAPSHOTS) {
  const published = releases.filter((release) => !release.draft).sort(byNewest);
  const snapshots = published.filter((release) => hasAsset(release, 'snapshot')).slice(0, keep);
  const evergreen = published.find(
    (release) => !release.prerelease && hasAsset(release, 'evergreen')
  );
  return {
    evergreenTag: evergreen?.tag_name ?? null,
    snapshotTags: snapshots.map((release) => release.tag_name),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const releases = JSON.parse(readFileSync(0, 'utf8'));
  console.log(JSON.stringify(selectReleases(releases)));
}
