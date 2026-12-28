---
name: release-version
description: Cut a new version of the Space Exploration PWA. Sets the package.json baseline to the next build number, adds the RELEASES.md entry, merges through a PR to main and publishes the GitHub Release that deploys it. Use when asked to release, cut, ship or publish a version, or to bump the version.
---

# Release a version

`docs/versioned-hosting.md#cutting-a-release` says what GitHub does with a release. This file is the checklist an agent follows to get there. Work through the steps in order, and skip any step that is already done. For example, if the PR is already merged when you resume, go to step 9.

## 1. Branch from main

- `git fetch origin main`, then branch from `origin/main` as `t3/release-v<major>-<minor>-<patch>` (for example `t3/release-v1-0-23`). The version in the branch name is the one you pick in step 2, so create the branch with a placeholder and rename it with `git branch -m` once you know the version.
- Never commit to `main` directly.

## 2. Pick the version

- `version` in `package.json` is only the **baseline**. Every merged PR raises the build number by one patch without editing it (`docs/versioned-hosting.md#version-numbers`). Read the number `main` carries with `npm run version:current` on the fresh branch from step 1, not from `package.json`.
- **Default: the next patch after that number** (if it prints `1.0.22`, release `1.0.23`). A number below it would send the build number backwards. Bump the minor or major number only when the user names it, such as "minor" or "2.0.0".
- If the user names an exact version, use it only when it is `MAJOR.MINOR.PATCH` and higher than the number `npm run version:current` prints. Reject anything else.
- Use a prerelease suffix (`1.1.0-rc.1`) only when the user asks. A prerelease is served at `/prod/<version>/` only and does not move `/`.
- The tag is `v<version>`.

## 3. Set the baseline

- Run `npm version <version> --no-git-tag-version`. This updates `package.json` and `package-lock.json` together. No other file holds the version. The release commit then carries exactly `<version>`, because the build number starts counting again from the commit that changes the baseline, and the Game tab and the state log show it.
- Check with `npm run version:current`: it prints `<version>`.

## 4. Add the RELEASES.md entry

- Add a new `## v<version>` section at the top of `RELEASES.md`, newest first, with `Released YYYY-MM-DD.` (the date you publish).
- List the **key features that are new in this release** as a bulleted list: one plain-language line each, most important first.
- Find them by comparing with the previous release: read the entries in `RELEASES.md` and `git log --oneline <previous-release-commit>..origin/main`. The previous release commit is the `main` commit the last `v<previous>` GitHub Release points at. If no earlier GitHub release exists, say so in the intro, as the v1.0.1 entry does.
- Do not repeat a feature that an earlier entry already lists. Leave out bug fixes unless they change how a player plays.

## 5. Local gates

- Do **not** run `npm run verify` locally. CI runs its checks on the PR, and `release.yml` will not publish unless CI passed for the release commit.
- Do run `npm run check:fast` before every push. CLAUDE.md requires it, and it takes about a minute and a half.
- Do not run the `pr-audit-handoff` skill for a release PR, because it runs the full local gates.

## 6. Commit, push and open a Draft PR

- Commit as `Release v<version>`.
- Before pushing, check whether `main` moved: `git fetch origin main`, then `git merge origin/main` if it did. Run `npm run check:fast` again after a merge.
- `git push -u origin <branch>`.
- `gh pr create --draft --base main --title "Release v<version>"`. The body is the new RELEASES.md section, then one line: `Local gates were not run; CI is the check.`
- Link the PR with the link tool if one is available.
- Do not arm auto-merge yet. GitHub refuses auto-merge on a Draft.

## 7. Get approval, then arm auto-merge

- Ask the user whether to mark the PR ready and arm auto-merge. CLAUDE.md forbids marking a PR ready for review without approval, so do not do it on your own.
- Once the user approves: `gh pr ready <number>`, then `gh pr merge <number> --auto --squash`.
- Check `gh pr view <number> --json mergeStateStatus`. If it says `BEHIND`, merge `origin/main` in, run `npm run check:fast`, push, and check again before you arm auto-merge.

## 8. Wait for the merge

- Call `watch_pull_request` on the PR and end the turn. Do not poll CI, sleep or use `gh pr checks --watch`.
- Do not merge manually, and do not merge a red PR, unless the user approves.
- A person may merge the PR by hand. When you resume and the PR is `MERGED`, go to step 9.

## 9. Publish the GitHub Release

- Get the merge commit: `gh pr view <number> --json mergeCommit --jq .mergeCommit.oid`. Use that SHA, not `origin/main`, because later commits may already have landed on `main`.
- Check the release commit: `git show <SHA>:package.json` must show the new version, and `gh run list --workflow ci.yml --commit <SHA> --status success` must list a run.
- Create the release on that commit:
  `gh release create v<version> --target <SHA> --title "v<version>" --notes-file <file-with-the-RELEASES.md-section>`.
  Add `--prerelease` only for a prerelease.
- `release.yml` builds the bundles, attaches the zips and redeploys Pages. Give the user the release URL. Do not poll the workflow.
- The versions page at `/versions/` lists the release only after that deploy finishes. If it still looks empty, check the `release.yml` and `deploy-pages.yml` runs.

## Rollback

Delete the release, or mark it as a prerelease. The next deploy then serves the previous release at `/`.

## Rules

- Publish only from a commit on `main` that passed CI. `release.yml` rejects any other commit.
- Never move or reuse an existing `v<version>` tag, and never edit a published release.
- Never mark a PR ready, merge it or bypass a required check without the user's approval.
