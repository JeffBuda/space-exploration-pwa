---
name: pr-audit-handoff
description: Post-implementation audit and Principal Dev handoff generator. Invoke after completing any feature or bugfix in T3 Code to verify zero AI slop, enforce architectural rules, run all quality gates, and produce a clean, copy-pasteable audit bundle for the Principal Dev (Hydrogen) to cross-check against the Living Design & Architecture Bible.
---

# Post-Implementation Audit & Principal Dev Handoff

Execute this workflow **immediately after finishing implementation** and **before** concluding your turn or opening a PR. Do not skip any step.

---

## Step 1 — Automated Quality, Coverage & Browser DOM Gates

Run the repository's verification commands sequentially and fix any failures before proceeding:

1. **TypeScript strict check:**

   ```bash
   npx tsc --noEmit
   ```

2. **Lint (if present):**

   ```bash
   npm run lint
   ```

3. **Unit & component tests (Vitest):**

   ```bash
   npm run test -- --run
   ```

4. **Dead code & unused exports (Knip, if configured):**

   ```bash
   npx knip || true
   ```

5. **Build verification:**

   ```bash
   npm run build
   ```

6. **Browser DOM gates (UI/component/hook/style changes only):**
   If UI/component/hook/style files changed and `npm run test:e2e` exists, run:
   ```bash
   npm run test:e2e
   ```
   Verify zero `console.error` / `pageerror` events and non-zero bounding boxes at the `390×844` iOS portrait profile (iPhone 14 in `playwright.config.ts`).

**No binary screenshots:** Do **not** generate, save, or attach `.png` screenshots in this skill — some AI providers do not support image uploads in PR descriptions.

---

## Step 2 — Hard Exclusion ("AI Slop") Audit

Check all changed and created files (`git diff --name-only origin/main...HEAD` or, when `origin/main` is unavailable, `git diff --name-only HEAD`) for the following. Fail and remove immediately if any appear in `src/`:

- **Forbidden frameworks:** `solid-js`, `@kobalte/*`, `corvu`
- **Forbidden mechanics:** ship upgrades (engine, hull, shield, weapon, scanner, cargo), alien relics, synthetic/refined alloys, Dark Matter, Overflow Reserve Energy, consumable time-skip chips
- **Forbidden storage/timers:** `localStorage` for game save data (IndexedDB `space_idle_db` only), `setInterval` for core game progression timers
- **Forbidden data rules:** cargo capacity caps (the Cargo Hold is unlimited), non-integer Credits (Credits must use integer `Math.floor`)
- **Architectural boundary check:** `src/engine/` contains zero React/DOM imports (`react`, `react-dom`, `vaul`, `lucide-react`) and mutates zero input state objects (no parameter reassignment, no `push`/`pop`/`splice`/`shift`/`unshift`/`sort`/`reverse` on inputs).

---

## Step 3 — Refresh `docs/CODEBASE_SNAPSHOT.md` & Collect Compact Diffs

1. **Refresh the codebase snapshot:**
   ```bash
   node scripts/generate-snapshot.mjs || true
   ```
2. **Gather diff evidence:**
   ```bash
   git status -s
   git diff --stat            # exclude package-lock.json
   git diff docs/CODEBASE_SNAPSHOT.md
   git diff -U3 -- src/engine/ src/types/   # exclude test files and giant static data arrays
   ```

---

## Step 4 — Output Compact Principal Dev Audit Bundle

Format the final response as:

```markdown
## 🔍 Principal Dev Audit Bundle

### 1. Verification Gate Results & Anti-Slop Audit

- `tsc --noEmit`: PASS / FAIL
- `npm run lint`: PASS / FAIL (not run if not configured)
- `vitest`: PASS (X/Y tests) / FAIL
- `knip`: PASS / FAIL (skipped if not configured)
- `npm run build`: PASS / FAIL
- `test:e2e`: PASS / FAIL / skipped (no UI changes)
- **Anti-Slop Audit:** CLEAN — 0 forbidden mechanics/frameworks, 0 storage/timer violations, 0 engine boundary leaks

### 2. Changed & Created Files

<paste `git status -s` and `git diff --stat` output, excluding lockfiles>

### 3. Codebase Snapshot & Type Contract Diff

<paste `git diff docs/CODEBASE_SNAPSHOT.md`, or list added/changed exported types, constants, and engine signatures from the refreshed snapshot>

### 4. Engine & State Logic Diff

<paste `-U3` diff of `src/engine/` and `src/types/` (test files and giant static data arrays excluded)>

### 5. Behavioral & UI Contract Summary

- **Components touched:** ...
- **`GameState` fields read:** ...
- **Actions / pure functions dispatched:** ...
- **New/updated test assertions proving behavior:** ...
- **Intentional omissions / deferred edge cases:** ...
```

**Strict rule:** Never summarize engine or type changes vaguely ("updated engine logic"). Include verbatim diffs for `src/engine/` and `src/types/` so the Principal Dev can audit every line against the Living Design & Architecture Bible. The audit bundle must be the last substantive section of any PR description.
