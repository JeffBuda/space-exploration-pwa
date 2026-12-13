---
name: pr-audit-handoff
description: Post-implementation audit and code review bundle generator. Invoke after completing any feature or bugfix in T3 Code to verify zero AI slop, enforce architectural rules, run all quality gates, and produce a clean, copy-pasteable code review bundle for a reviewer to cross-check against the Living Design & Architecture Bible.
---

# Post-Implementation Audit & Code Review Bundle

Execute this workflow **immediately after finishing implementation** and **before** concluding your turn or opening a PR. Do not skip any step.

---

## Step 1 — Automated Quality, Coverage & Browser DOM Gates

Run the repository's verification commands sequentially and fix any failures before proceeding. Before **every** `git push` (not just at PR creation), also run the fast pre-push gate plus the Vitest tests relevant to the change, and fix failures locally — never push a branch that fails a sub-minute static/contract gate:

**Docs-only shortcut (check first):** if the change is documentation-only under the shared classifier (`scripts/classify-changes.mjs` reports no code category — Markdown, `docs/**`, `screenshots/**`, agent-skill trees only; `npm run verify` auto-detects it against `--base`), run ONLY the minimum suite and say so in the bundle: `npm run format:check` and `npm run guards -- --base=origin/<base>`. Skip steps 0-5 and 7-10 below and do not refresh the snapshot (it tracks engine/type signatures only, which docs cannot change). Still do the Step 2 slop audit. Any doubt (empty diff, unknown base, one code-category file) means NOT docs-only: run everything (`--full` forces it in `verify`). Full rules: `CLAUDE.md` § Docs-Only Changes.

0. **Fast pre-push gate:**

   ```bash
   npm run check:fast   # typecheck + lint + format:check + knip + knip:prod + depcruise + minigames:check
   npx vitest run <test files you touched>
   ```

1. **TypeScript strict check:**

   ```bash
   npx tsc --noEmit
   ```

2. **Lint (if present):**

   ```bash
   npm run lint
   ```

3. **Unit & component tests with coverage (Vitest, v8):**

   ```bash
   npm run test:coverage
   ```

   This also writes `coverage/lcov.info`. For quick iteration, `npx vitest run --project=node` (engine, fuzz, log replay, architecture) and `npx vitest run --project=jsdom` (components, App shell) run the two environments separately.

4. **Diff coverage gate (>= 85% of new/changed executable lines):**

   ```bash
   npm run diff-coverage   # needs coverage/lcov.info from step 3 and origin/main
   ```

   Every executable line you add or modify under `src/` must be covered by unit tests: **>= 85%** of those lines (the CI `Diff Coverage (>=85%)` check fails below that). Add tests for the uncovered lines it lists; never lower the threshold.

5. **Dead code, unused exports & dependency graph:**

   ```bash
   npm run knip
   npm run knip:prod
   npm run depcruise   # zero circular deps + one-way layering: types -> constants -> engine -> hooks -> components -> App.tsx
   ```

6. **Slop guards (suppression ratchet, comment policy, docs-path check, minigame scope):**

   ```bash
   npm run guards -- --base=origin/<the branch your PR targets>
   ```

   Pass the branch the PR targets (`origin/main`, or the branch below you in a stacked PR).

7. **Formatting:**

   ```bash
   npm run format:check
   ```

8. **Build verification** (mirrors CI's `Production Build` job):

   ```bash
   npm run build
   npm run check:bundle      # gzipped JS <= 350 KB, CSS <= 50 KB
   npm run build-storybook   # Storybook builds and indexes every story
   ```

9. **Browser DOM gates (UI/component/hook/style changes only):**
   If UI/component/hook/style files changed and `npm run test:e2e` exists, run:

   ```bash
   npm run test:e2e
   ```

   Verify zero `console.error` / `pageerror` events and the geometry contracts in `tests/e2e/browser-controls.spec.ts` (no horizontal overflow, action dock above the drawer, every control >= 44x44 and >= 48px tall in the dock, Star Map >= 300x300) at the `390×844` iOS portrait profile, on both Chromium and WebKit. Use semantic role/ARIA assertions; never add `toHaveScreenshot()` pixel snapshots.

   If components, stories, CSS or Storybook config changed, also run the Storybook axe/elemental audit:

   ```bash
   CI=1 npm run test:e2e:storybook   # CI=1 = 2 workers + 1 retry, like GitHub Actions
   ```

   Locally it also passes without `CI=1` (4 workers, ~2.5 min); the per-test budget is 300s so CPU contention no longer causes false timeouts.

10. **Mutation testing (engine changes only, non-blocking):** report the score; do not lower `stryker.config.mjs` thresholds.

```bash
npm run test:mutation -- --mutate "src/engine/<changed-file>.ts"   # ~2 min for a small file, 15-20+ min for widely-imported ones
```

Run it only on the changed engine files, one `--mutate` value per run or a comma-separated list. Never run the full suite locally (~3.1k mutants, hours): CI does it weekly. For the PR itself CI also runs this scoped job (`mutation.yml`, advisory, never a required check), so a local run is only needed to put the score in the bundle before the PR exists. See `docs/mutation-testing.md`.

11. **Minigame changes only (anything under `src/minigames/` or `src/engine/minigames/`):** run the fast loop, which covers lint, layering and the minigame tests in about a minute:

    ```bash
    npm run minigames:check
    ```

    A new game comes from `npm run new:minigame` (see the `new-minigame` skill). In the PR body add a **New minigame** block: the brief, the contract result, the golden-hash decision row, and a human playtest note (who played it, on what device).

**Screenshots are attached to the PR, never committed:** If the PR changes UI, screens, HUD, drawers, maps or styles, attach screenshots of the improvements with the latest `gh` CLI, which supports image attachments (v2.99.0 or newer). The audit bundle itself contains no screenshot content and no image markup.

- **Tooling:** run `gh --version`. If it is older than v2.99.0, upgrade `gh` first. Run `gh auth status` to confirm write access to the repo. If the upload is not possible, say so in the handoff. Do not commit binaries as a fallback.
- **Capture:** run `npm run build`, serve it with `npm run preview -- --port 4173` in the background, and use Playwright against `http://localhost:4173/space-exploration-pwa/`. Take a mobile view (iPhone 14 profile, 390×844) and a desktop view (1280×800) of each changed screen. Land on each screen with `seedGameRun` from `tests/e2e/helpers/seedIndexedDb.ts`. Each image must show the HUD bar screen name. Stop the preview server when you are done.
- **Location:** write the PNGs to the session scratchpad directory, outside the repository. Do not `git add` them, do not write them anywhere in the working tree, and do not leave them in the repo.
- **Attach:** attach at PR creation with `gh pr create` or `gh pr edit`, one `--attach '<absolute path>#<alt text>'` per image. For example: `gh pr edit <n> --attach 'C:/…/scratchpad/mobile-changed.png#Mobile: Signal Jammer' --attach 'C:/…/scratchpad/desktop-changed.png#Desktop: Signal Jammer'`. If a later push changes the rendered output, attach the new images with `gh pr comment --attach`.

Nemotron and Baidu models skip screenshot steps entirely.

---

## Step 2 — Hard Exclusion ("AI Slop") Audit

Check all changed and created files (`git diff --name-only origin/main...HEAD` or, when `origin/main` is unavailable, `git diff --name-only HEAD`) for the following. Fail and remove immediately if any appear in `src/`:

- **Forbidden frameworks:** `solid-js`, `@kobalte/*`, `corvu`
- **Forbidden mechanics:** ship upgrades (engine, hull, shield, weapon, scanner, cargo), alien relics, synthetic/refined alloys, Dark Matter, Overflow Reserve Energy, consumable time-skip chips
- **Forbidden storage/timers:** `localStorage` for game save data (IndexedDB `space_idle_db` only), `setInterval` for core game progression timers
- **Forbidden data rules:** cargo capacity caps (the Cargo Hold is unlimited), non-integer Credits (Credits must use integer `Math.floor`)
- **Architectural boundary check:** `src/engine/` contains zero React/DOM imports (`react`, `react-dom`, `vaul`, `lucide-react`) and mutates zero input state objects (no parameter reassignment, no `push`/`pop`/`splice`/`shift`/`unshift`/`sort`/`reverse` on inputs).

---

## Step 3 — Collect Compact Diffs

**Gather diff evidence:**

```bash
git status -s
git diff --stat            # exclude package-lock.json
git diff -U3 -- src/engine/   # exclude test files and giant static data arrays
```

`node scripts/generate-snapshot.mjs` writes `docs/CODEBASE_SNAPSHOT.md`, a list of source files and exported engine signatures. Regenerate it **only** when exported types/signatures in `src/engine/`, `src/types/`, or `src/lib/featureFlags.ts` actually changed in this PR — never regenerate it on routine PRs, to avoid no-op timestamp/formatting churn and merge conflicts across parallel PRs. The file is git-ignored: read it if it helps, and never commit it.

---

## Step 4 — Output Compact Code Review Bundle

The PR description puts a **Pull Request Explanation** section (pseudocode, a Mermaid diagram, and risks and gaps; see `CLAUDE.md` PR rule 4) before this bundle. Write that section yourself. This skill outputs only the bundle.

Format the final response as:

```markdown
## 🔍 Code Review Bundle

### 1. Verification Gate Results & Anti-Slop Audit

- `tsc --noEmit`: PASS / FAIL
- `npm run lint`: PASS / FAIL (not run if not configured)
- `npm run check:fast` (typecheck + lint + format:check + knip + knip:prod + depcruise + minigames:check): PASS / FAIL
- `vitest` (`test:coverage`): PASS (X/Y tests) / FAIL
- `diff-coverage` (>= 85% of changed executable lines): PASS (N%) / FAIL
- `knip` / `knip:prod`: PASS / FAIL (skipped if not configured)
- `npm run depcruise`: PASS / FAIL
- `npm run guards`: PASS / FAIL
- `format:check`: PASS / FAIL
- `npm run build` / `check:bundle` / `build-storybook`: PASS / FAIL
- `test:e2e`: PASS / FAIL / skipped (no UI changes)
- `test:e2e:storybook` (`CI=1`): PASS / FAIL / skipped (no component/story/CSS changes)
- `test:mutation` (scoped to changed engine files): mutation score N% / skipped (no engine changes)
- **Anti-Slop Audit:** CLEAN — 0 forbidden mechanics/frameworks, 0 storage/timer violations, 0 engine boundary leaks

### 2. Changed & Created Files

<paste `git status -s` and `git diff --stat` output, excluding lockfiles>

### 3. Type Contract Diff

<list added/changed exported types, constants, and engine signatures, from `git diff -U3 -- src/engine/`>

### 4. Engine & State Logic Diff

<paste `-U3` diff of `src/engine/` (test files and giant static data arrays excluded)>

### 5. Behavioral & UI Contract Summary

- **Components touched:** ...
- **`GameState` fields read:** ...
- **Actions / pure functions dispatched:** ...
- **New/updated test assertions proving behavior:** ...
- **Intentional omissions / deferred edge cases:** ...
```

**Strict rule:** Never summarize engine or type changes vaguely ("updated engine logic"). Include verbatim diffs for `src/engine/` so a reviewer can audit every line against the Living Design & Architecture Bible. The Code Review Bundle must be the last substantive section of any PR description.

---

## Step 5 — Arm Auto-Merge, Then Stop

Immediately after creating the PR, arm auto-merge so GitHub merges it once every required check passes:

```bash
gh pr merge --auto --squash
```

Never burn turns polling CI afterwards (no `gh pr checks --watch`, sleep loops, or repeated status reads) — arm auto-merge and end the turn. Do not manually merge or bypass required checks without explicit user approval; if auto-merge cannot be armed (permissions, branch protection, draft restrictions), say so in the handoff instead of polling.
