# Versioned hosting on GitHub Pages

One repository serves several versions of the game. Each version is a **bundle**: the game, Storybook, the PyBot IDE and the PyBot docs, all built from one commit under one base path. A bundle never links to another bundle's files.

| URL (under `https://<owner>.github.io/<repo>/`) | Bundle                                                                                | Updated by           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------- |
| `/` (evergreen)                                 | The newest non-prerelease release. Until the first release exists, it follows `main`. | a release, a push    |
| `/dev/`                                         | `main`                                                                                | every push to `main` |
| `/prod/<version>/`                              | The newest 10 releases, prereleases included                                          | a release            |
| `/versions/`, `/versions.json`                  | The version switcher page and the same list for machines                              | every deploy         |

Inside each bundle: the game at `<bundle>/`, then `storybook/`, `pybot-ide/` and `pybot-docs/`, plus `bundle.json` (channel, version, commit, base path, storage namespace).

## Version numbers

`version` in `package.json` is the **baseline**, not the number of the current build. Every build derives its number from git: the baseline plus one patch for each commit on `main`'s first-parent line since the commit that last changed the baseline. A squash-merged PR is one commit, so each merged PR raises the patch by one. No bot commits to `main` and no PR edits the version, so concurrent PRs never conflict over it.

- `npm run version:current` prints the number of the checked-out commit (`scripts/version/derivedVersion.mjs`). Only `main` gives numbers that are stable: a PR branch counts its own commits.
- `vite.config.ts` hands the number to the game as `VITE_APP_VERSION`. The Game tab and the state log show it, and `/dev/` shows the number of the latest merge.
- A release bundle shows its tag's version instead (`scripts/bundle/build.mjs`), which is the baseline that the release commit set.
- Counting needs the full history, so `deploy-pages.yml` checks out with `fetch-depth: 0`. A build on a shallow clone shows the baseline.
- To raise the minor or major number, edit the baseline in a PR with `npm version <version> --no-git-tag-version`. The merge commit carries exactly that version and the count starts again from it.

## Cutting a release

1. Set `version` in `package.json` to the new version and merge it to `main`. The new version is the next patch after the number `npm run version:current` prints on `main` (see [Version numbers](#version-numbers)), so numbers never go backwards. Wait for CI to pass.
2. Publish a GitHub Release on that commit with the tag `v<version>` (for example `v1.2.0`). Mark it as a prerelease to get `/prod/<version>/` only, without moving `/`.
3. `release.yml` checks the tag against `package.json`, that the commit is on `main` and that CI passed. It builds the bundles, attaches `bundle-<version>-snapshot.zip` (and `-evergreen.zip` for a full release) to the release, then runs `deploy-pages.yml`.

**Rollback:** delete the release, or mark it as a prerelease. The next deploy serves the previous release at `/`.

## Why every deploy rebuilds the whole site

`deploy-pages.yml` assembles the site from finished bundles (`main`, the release zips) every time, so it never has to read the live site and a cancelled run loses nothing. GitHub Pages replaces the whole site on each deploy, which is why the site is never updated in parts.

## Saves

All bundles share one browser origin, so each bundle gets its own storage names through `VITE_STORAGE_NS` (`src/lib/storageNamespace.ts`, and `src/pybot-ide/io/databaseName.ts` for the IDE):

- the evergreen bundle keeps the original names (`space_idle_db`, `pybot-ide`, …), so existing saves carry over;
- `/dev/` adds the suffix `__dev`, and `/prod/<version>/` adds `__v<version>` (dots become underscores).

Playing an older snapshot therefore starts a fresh run and cannot damage the evergreen save.

## Service workers

The game's service worker covers everything under its base path, so the evergreen worker (scope `/<repo>/`) would otherwise answer for `/dev/`, `/prod/…` and `/versions/`. `navigateFallbackDenylist` (`src/lib/pwaManifest.ts`) excludes those paths, and `cleanupOutdatedCaches` is off because Workbox would delete the precaches of the nested scopes.

### Update detection

Every channel that can change (`/` and `/dev/`) updates in place. The game asks the server for a new `sw.js` (`src/lib/registerServiceWorker.ts`):

- when the page opens, because Safari may skip its own check if the last one is under a day old, and an installed iPhone app is closed and reopened far more often than that;
- when the app comes back to the foreground, at most once an hour (timers are throttled in the background on iOS);
- when the player taps **Check for updates** in the Game tab. That group also shows the version, the channel, the full address of the install, when this device first ran the version ("Installed / updated", kept in localStorage per bundle by `src/lib/installRecord.ts`, because the browser does not say when a service worker took over) and when the server last answered a check (kept in memory, so it reads "Not yet" until the first check of a launch).

A new worker installs in the background and the player is asked to reload (`PwaUpdateBanner`). Tapping **Later** hides the prompt only until the next check finds the update still waiting. A release snapshot (`/prod/<version>/`) never changes, so it has nothing to update to; the Game tab says so. Its newer releases are separate versions with their own saves.

**Force UI Update (Preserve Save)** in the Game tab is the way out of a copy that will not update (`src/lib/forceUpdate.ts`). After a confirmation, and only if the server answers, it unregisters the service worker that answers for the page, deletes that scope's precache (the cache whose name ends with the scope's full URL, never another channel's or the voice caches) and reloads. It never touches IndexedDB or localStorage, so the saved run survives. Offline it changes nothing, because a reload with no cached files would leave the player without the game.

The Game tab names the channel from the bundle's own base path, so an evergreen build running at a `dev/` or `prod/` address (an old evergreen service worker answering for it) is flagged there.

## Building a bundle locally

```bash
npm run bundle:build -- --channel=dev --version=dev \
  --base=/space-exploration-pwa/dev/ --site-base=/space-exploration-pwa/ --ns=dev \
  --out=bundles/dev
```

It needs the Python docs dependencies (`pip install -r requirements-docs.txt`), builds the game first and the other parts after it, then runs `scripts/bundle/check.mjs`, which fails on a missing part, a manifest scoped to another base, a service worker that precaches another part, or any absolute link that leaves the bundle's base.
