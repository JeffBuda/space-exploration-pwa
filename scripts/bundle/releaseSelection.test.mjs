import { describe, expect, it } from 'vitest';
import { selectReleases } from './releaseSelection.mjs';

const release = (
  tag,
  day,
  { prerelease = false, draft = false, variants = ['snapshot', 'evergreen'] } = {}
) => ({
  tag_name: tag,
  published_at: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`,
  prerelease,
  draft,
  assets: variants.map((variant) => ({ name: `bundle-${tag.slice(1)}-${variant}.zip` })),
});

describe('selectReleases', () => {
  it('has nothing to publish without releases', () => {
    expect(selectReleases([])).toEqual({ evergreenTag: null, snapshotTags: [] });
  });

  it('serves the newest non-prerelease as evergreen and keeps every release as a snapshot', () => {
    const releases = [
      release('v1.0.0', 1),
      release('v1.2.0-rc.1', 20, { prerelease: true, variants: ['snapshot'] }),
      release('v1.1.0', 10),
    ];
    expect(selectReleases(releases)).toEqual({
      evergreenTag: 'v1.1.0',
      snapshotTags: ['v1.2.0-rc.1', 'v1.1.0', 'v1.0.0'],
    });
  });

  it('keeps only the newest snapshots', () => {
    const releases = [1, 2, 3, 4].map((day) => release(`v1.0.${day}`, day));
    expect(selectReleases(releases, 2).snapshotTags).toEqual(['v1.0.4', 'v1.0.3']);
  });

  it('skips drafts, releases without bundle zips and tags it does not recognise', () => {
    const releases = [
      release('v2.0.0', 25, { draft: true }),
      release('v1.9.0', 24, { variants: [] }),
      release('v1.8.0', 23, { variants: ['snapshot'] }),
      release('nightly', 22),
      release('v1.7.0', 21),
    ];
    expect(selectReleases(releases)).toEqual({
      evergreenTag: 'v1.7.0',
      snapshotTags: ['v1.8.0', 'v1.7.0'],
    });
  });
});
