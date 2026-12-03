---
name: gh-attach-screenshots
description: Upload screenshot images to GitHub PRs/issues via the gh CLI --attach flag, including alt text and multi-file batches.
---

# Upload Screenshot Images to GitHub PRs/Issues via gh

Use this skill whenever you need to attach local image (or video) files to a GitHub pull request, issue, or comment. The `gh --attach` flag was added in gh CLI v2.106.0 (late 2026); older versions do not support it.

## Prerequisites

- GitHub CLI installed and authenticated (`gh auth login`, `gh auth status`).
- gh version ≥ `2.106.0` (check with `gh --version`).
- You know the target repo (`--repo owner/name`) and the PR/issue number.

## Verify gh version

```bash
gh --version
```

If below `2.106.0`, upgrade the CLI before using `--attach`.

## Attach to an existing PR or issue (comment)

Use `gh pr comment <number>` or `gh issue comment <number>`:

```bash
gh pr comment 35 --repo JeffBuda/space-exploration-pwa \
  --body "US-012 screenshot captures (390×844 iOS portrait):" \
  --attach 'artifacts/pr-screenshots/01-star-system-hub.png#Star System Hub' \
  --attach 'artifacts/pr-screenshots/02-spaceport-market.png#Spaceport Market'
```

## Attach when editing an existing PR/issue body

Use `gh pr edit <number>` or `gh issue edit <number>` (the attachment is appended to the body):

```bash
gh pr edit 35 --repo JeffBuda/space-exploration-pwa \
  --attach 'artifacts/pr-screenshots/03-in-transit.png#In Transit'
```

## Attach when creating a new PR or issue

Pass `--attach` to `gh pr create` or `gh issue create`:

```bash
gh pr create --title "Fix UI alignment" --body "Updated layout." \
  --attach './screenshot.png#Before fix' \
  --attach './after.png#After fix' \
  --repo JeffBuda/space-exploration-pwa
```

## Critical shell quoting rule

Always **quote each `--attach` value** in single quotes, including the `#alt-text` suffix. The shell treats `#` and spaces as argument separators, so unquoted values get split into multiple positional args and the command fails with `accepts at most 1 arg(s)`.

- ✅ Correct: `--attach 'file.png#Alt text'`
- ❌ Broken: `--attach file.png#Alt text` (shell splits into 2 args)

## Multi-file batches

Repeat `--attach` once per file, up to 50 files per command. Each file can have its own alt text:

```bash
gh pr edit 35 --repo JeffBuda/space-exploration-pwa \
  --attach 'a.png#First' \
  --attach 'b.png#Second' \
  --attach 'c.png#Third'
```

## Image sizing — scale screenshots for standard monitors

Raw mobile screenshots (e.g. 390×844 iOS portrait at @3x device scale) can render uncomfortably large on standard-resolution desktop monitors when attached to GitHub. Scale them down before attaching so they fit comfortably within a typical PR comment/viewport.

Check if ImageMagick is available:

```bash
magick --version   # ImageMagick 7
# or
convert --version  # ImageMagick 6
```

Scale a screenshot to a max width of 768px (reasonable for standard monitors), preserving aspect ratio:

```bash
# ImageMagick 7
magick artifacts/pr-screenshots/01-star-system-hub.png -resize 768x artifacts/pr-screenshots/01-star-system-hub.scaled.png

# ImageMagick 6
convert artifacts/pr-screenshots/01-star-system-hub.png -resize 768x artifacts/pr-screenshots/01-star-system-hub.scaled.png
```

Batch-scale all screenshots in a directory:

```bash
for f in artifacts/pr-screenshots/*.png; do
  magick "$f" -resize 768x "${f%.png}.scaled.png"
done
```

Then attach the scaled copies (e.g. `*.scaled.png`) to the PR/issue:

```bash
gh pr edit 35 --repo JeffBuda/space-exploration-pwa \
  --attach 'artifacts/pr-screenshots/01-star-system-hub.scaled.png#Star System Hub' \
  --attach 'artifacts/pr-screenshots/02-spaceport-market.scaled.png#Spaceport Market'
```

- **Target max width:** ~768px fits most standard monitors without horizontal scrolling.
- **Keep aspect ratio:** `-resize 768x` (height omitted) preserves proportions.
- **PNG is fine:** GitHub displays PNG attachments natively; no need to convert to JPEG.

## Remove / delete screenshots from a PR or issue

There is **no `gh pr attachment delete` or `gh issue attachment delete` command** — `gh` cannot purge uploaded assets directly. The only way to remove an attached screenshot from a PR/issue is to strip its image markdown reference (`![alt](url)`) from the body. The underlying GitHub asset may still exist in storage, but it will no longer render on the PR.

**Workaround:**

1. Dump the current PR body to a temp file:

   ```bash
   gh api repos/JeffBuda/space-exploration-pwa/pulls/35 --jq '.body' > /tmp/pr35_body.md
   ```

2. Remove the outdated image line(s) (and any adjacent blank lines). Inspect first:

   ```bash
   grep -n "user-attachments" /tmp/pr35_body.md
   ```

   Then delete the line range containing the unwanted attachment(s), e.g. lines 104–114:

   ```bash
   sed '104,114d' /tmp/pr35_body.md > /tmp/pr35_body_new.md
   ```

3. Verify only the desired attachments remain:

   ```bash
   grep -c "user-attachments" /tmp/pr35_body_new.md   # expect 5
   ```

4. Write the cleaned body back:

   ```bash
   gh pr edit 35 --repo JeffBuda/space-exploration-pwa --body-file /tmp/pr35_body_new.md
   ```

   The PR updates in place; the removed screenshots no longer render.

**Tip:** When re-attaching corrected screenshots (e.g. after a code fix), do the body-cleanup *first*, then attach the new set — otherwise you'll end up with duplicates (5 outdated + 5 current = 10 references), as happened on PR #35.

## Behavior notes

- Attachments upload as GitHub assets; references already in the body (e.g. `![alt](./file.png)`) are rewritten to point at the uploaded asset.
- Attachments not referenced in the body are appended to the end of the comment/body.
- If some attachments upload and others fail, the PR/issue is still updated with the successful ones, but the command exits non-zero and prints the URL.
- Video renders as a player and cannot be given alt text.
