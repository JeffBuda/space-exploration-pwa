---
name: release-version
description: Cut a new version of the Space Exploration PWA. Bumps package.json (patch by default), adds the RELEASES.md entry, merges through a Draft PR and publishes the GitHub Release that deploys it. Use when asked to release, cut, ship or publish a version, or to bump the version.
---

# Release a version

`docs/versioned-hosting.md#cutting-a-release` says what GitHub does with a release. This file is the checklist an agent follows to get there.

## 1. Pick the version

- Read `version` in `package.json`.
- **Default: bump only the patch number** (`1.0.1` → `1.0.2`). Bump the minor or major number only when the user names it, such as "minor" or "2.0.0".
- If the user names an exact version, use it only when it is `MAJOR.MINOR.PATCH`. Reject anything else.
- Use a prerelease suffix (`1.1.0-rc.1`) only when the user asks. A prerelease is served at `/prod/<version>/` only and does not move `/`.
- The tag is `v<version>`.

## 2. Branch from main

- `git fetch origin main`, then branch from `origin/main` as `t3/release-v<major>-<minor>-<patch>` (for example `t3/release-v1-0-2`).
- Never commit to `main` directly.

## 3. Bump the version

- Run `npm version <version> --no-git-tag-version`. This updates `package.json` and `package-lock.json` together. No other file holds the version: `src/lib/appVersion.ts` reads it from `package.json`, and the Game tab and the state log show it.

## 4. Add the RELEASES.md entry

- Add a new `## v<version>` section at the top of `RELEASES.md`, newest first, with `Released YYYY-MM-DD.` (the date you publish).
- List the **key features that are new in this release** as a bulleted list: one plain-language line each, most important first.
- Find them by comparing with the previous release: read the entries in `RELEASES.md` and `git log --oneline <previous-release-commit>..origin/main`. The previous release commit is the `main` commit the last `v<previous>` GitHub Release points at. If no earlier GitHub release exists, say so in the intro, as the v1.0.1 entry does.
- Do not repeat a feature that an earlier entry already lists. Leave out bug fixes unless they change how a player plays.

## 5. No local gates

- Do not run `npm run verify`, `npm run check:fast`, the test suite, lint or a build. CI runs all of them on the PR, and `release.yml` will not publish unless CI passed for the release commit. This overrides the pre-push and verify steps in `CLAUDE.md` for release work only.
- Do not run the `pr-audit-handoff` skill for a release PR, because it runs the local gates.

## 6. Commit, push and open a Draft PR

- Commit as `Release v<version>`.
- `git push -u origin <branch>`.
- `gh pr create --draft --base main --title "Release v<version>"`. The body is the new RELEASES.md section, then one line: `Local gates were not run; CI is the check.`
- Arm auto-merge with `gh pr merge --auto --squash`.
- Link the PR with the link tool if one is available.

## 7. Wait for the merge

- Call `watch_pull_request` on the PR and end the turn. Do not poll CI, sleep or use `gh pr checks --watch`.
- Do not merge manually, and do not merge a red PR, unless the user approves.
- Resume at step 8 once the PR is merged.

## 8. Publish the GitHub Release

- `git fetch origin main`, then `SHA=$(git rev-parse origin/main)`. Check that `SHA` is this PR's merge commit and that `node -p "require('./package.json').version"` at `SHA` equals the new version.
- Create the release on that commit:
  `gh release create v<version> --target <SHA> --title "v<version>" --notes-file <file-with-the-RELEASES.md-section>`.
  Add `--prerelease` only for a prerelease.
- `release.yml` builds the bundles, attaches the zips and redeploys Pages. Give the user the release URL. Do not poll the workflow.

## Rollback

Delete the release, or mark it as a prerelease. The next deploy then serves the previous release at `/`.

## Rules

- Publish only from a commit on `main` that passed CI. `release.yml` rejects any other commit.
- Never move or reuse an existing `v<version>` tag, and never edit a published release.
