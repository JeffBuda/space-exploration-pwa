# Agent Instructions — Space Exploration PWA

## Code Quality Principles

All code MUST adhere to these principles:

### Engine-First Architecture

**All game logic lives in `src/engine/`; UIs are thin.** More UIs will follow, so anything that decides game outcomes (timers, mining cycles, pirate ambushes and tolls, discovery, economy, victory) is pure engine code driven by actions (`TICK`, `TIME_SKIP_CLICK`, …) and reproducible from the seed. Components and hooks only render engine state and dispatch actions; they never own game-affecting timers or randomness. The engine is game-blind: it never imports a minigame. Each game is a slice in `src/minigames/<game>/` that the composition root `src/game/gameReducer.ts` injects into `createGameReducer`. The headless endgame bot (`src/engine/endgameSimulation.test.ts`) must be able to play the whole game using only the engine, `src/playkit/autopilot` and the injected games, with no UI.

### SOLID

- **Single Responsibility**: Each component, hook, function, or class does one thing. Split large components into smaller, focused ones.
- **Open/Closed**: Extend behavior via composition/new code, not by modifying existing working code.
- **Liskov Substitution**: Subtypes must be substitutable for their base types; prefer interfaces over concrete types.
- **Interface Segregation**: Many small, specific interfaces > one large interface. Props/state split by consumer needs.
- **Dependency Inversion**: Depend on abstractions (interfaces, hooks), not concretions. Inject dependencies via props/context.

### DRY (Don't Repeat Yourself)

- Extract repeated logic into shared hooks, utilities, or components.
- Avoid copy-pasted JSX/CSS/className patterns — create reusable UI primitives.
- Centralize constants, type definitions, and configuration in `src/lib/`.

### Small Single-Purpose Components

- Components render one conceptual UI piece. Target ≤ 60 lines per component function.
- Prefer many small components over few large ones.
- Co-locate related small components in the same file/directory.
- Use `src/components/ui/` for shared primitives (Button, Drawer, etc.).
- Use `src/components/` feature folders for domain-specific components.

### Elemental UI Composition (MANDATORY)

**All screen-level and game components MUST be composed from the elemental UI components in `src/components/elements/`, not raw HTML elements or ad-hoc Tailwind styling.**

The elemental components are the design system's building blocks:

- `ActionButton` — every button (variants: default/secondary/destructive/outline/ghost/icon).
- `StatusBadge` — every status, count, tier, or label chip.
- `InputControls` — Stepper, ToggleSwitch, PillGroup, SearchField for form/input needs.
- `TradeRow` — the standard market buy/sell line (symbol, name, rarity, bid, ask, Buy, Sell).
- `Tabs` — tab navigation (elemental `ElementalTabs`).
- `ProgressMeter` — every progress/meter bar.
- `ModalSheet` — modals, dialogs, and confirmation sheets.
- `CadenceClickerButton` — cadence-scaling tap interactions.

**Rules:**

- Do **NOT** use raw `<button>`, `<select>`, `<input>`, or hand-rolled progress/status/badge markup when an elemental component exists.
- Do **NOT** re-implement button variants, status tones, or progress bars inline with bespoke Tailwind class sets.
- Compose screen components by importing from `@/components/elements/*`. Screen components should be mostly composition; domain-specific logic stays in hooks/lib.
- Use semantic CSS variables (`hsl(var(--primary))`, `var(--sat)`, etc.) and the Tailwind tokens defined in the `@theme` block of `src/index.css` — never hardcode colors or inject `<style>` tags.
- When a new UI primitive is needed, add it to `src/components/elements/` (or `src/components/ui/` as its shadcn base) and write a Storybook story before using it in screens.

### Visual UX and Layout Contract

This app is a phone-first iOS-style PWA, not a scrolling web page. These rules are enforceable: `npm run guards` checks that this section stays present (`scripts/guards/visualContract.mjs`), and the browser geometry tests below are the gate for UI changes. The full testing program is `docs/testing-improvement-plan.md` (BT-1…BT-17, one BT per PR).

- **Viewport-contained shell.** On supported phone layouts the app shell (`Screen`, `h-dvh` in `src/components/layout/Screen.tsx`) fits the available viewport, and the **document/body must not scroll** vertically or horizontally. The reference phone viewport is iPhone 14, 390×844 (`playwright.config.ts`).
- **Fixed chrome + safe areas.** Top status/HUD chrome and bottom dock/drawer chrome stay in their designated positions and respect safe-area insets via `--sat`/`--sab`/`--sal`/`--sar` (`env(safe-area-inset-*, …)` in `src/index.css`). Content must never slide under that chrome or the screen edges.
- **Internal scrolling is opt-in.** Only explicitly designated content regions may scroll internally — today the main column, drawer/docked panels, and chat feed (`min-h-0 flex-1 overflow-y-auto overscroll-contain`, e.g. `ScreenParts.tsx`, `BottomDrawer.tsx`). A new scroll region must be deliberate and shrinkable (`min-h-0`/`min-w-0`); accidental nested scrollbars are defects.
- **No clipped, obscured, or off-screen "visible" UI.** Accidental clipping (including by an `overflow:hidden` ancestor), overlap, obscured controls, and off-screen CTAs are defects even when the element exists in the DOM. Important headings, labels, values, status/error messages, and CTAs must remain fully visible and readable.
- **Tokens govern layout.** Spacing, padding, sizing, and touch targets come from the design tokens in `src/index.css` (`@theme`, `--type-*` floors, semantic variables) through the elemental components above — no hardcoded sizes/colors or ad-hoc one-off spacing.
- **Stress cases are part of the design.** Long text, large numbers, multiline errors/status, empty and full states, and short-height/constrained viewports must be handled intentionally: wrap, shrink, or scroll inside a designated region. Truncate only deliberately, keeping the full value available via an accessible name or interaction where it matters.

**For UI-changing work:** identify the affected stories/screens; add or update real-browser geometry assertions (the app layout audit in `tests/e2e/helpers/layoutAudit.ts` / `layout-audit.spec.ts`, and Storybook browser checks where they exist) covering the relevant edge cases above; use real Playwright locator actions and keyboard input (`getByRole(...).click()`, …) — not synthetic `dispatchEvent('click')` — for hit-testing-sensitive controls; and update any visual baseline only for an intentional, reviewed change (the repo currently has no pixel-snapshot tests — see Mandatory Pre-Completion Checklist). **Compiling, rendering, or passing RTL/jsdom tests alone does not establish visual correctness** — jsdom has no layout, so only a real browser can expose clipping, overlap, and scroll defects.

### Enforced Budgets (ESLint)

- Components (`src/components/**`): ≤ 150 lines / complexity ≤ 10 / depth ≤ 4 per function (aim for ≤ 60 lines — see Small Single-Purpose Components).
- App & lib functions (excluding stories): ≤ 200 lines / complexity ≤ 20 / depth ≤ 5 per function.
- Storybook demo files: ≤ 400 lines / complexity ≤ 30 / depth ≤ 6 (refactor demos toward shared patterns).
- No `any`, no duplicate imports, no unstable nested components, required `jsx-key`.
- **Strict typed linting:** `strictTypeChecked` + `stylisticTypeChecked` run as errors with `--max-warnings 0`, so there are no warnings to ignore. Use `lookup(record, key)` from `src/lib/records.ts` for `Record<string, T>` lookups that can miss (and `omitKey` instead of `delete`), and `noop` from `src/lib/noop.ts` instead of empty callbacks.
- **Layer boundaries (`boundaries/dependencies`):** components may import engine **types**, `constants.ts` and the pure render-math helpers (`routeEngine`, `systemOrbitLayout`) only; game logic reaches components through hooks/`src/app`. The allowlist lives in `eslint.config.js` (file categories `engine-types`, `engine-constants`, `engine-render-math`). Test files are exempt.

## Default Workflow for Code-Change Requests

Whenever a prompt implies code changes (a feature, fix, UI tweak, refactor, test or doc-in-repo edit), **always**, without being asked:

1. Implement the change, iterating as described in [Verification Budget](#verification-budget).
2. When the change is complete, run `npm run verify` once locally and fix every FAIL. Do not rely on CI to find them.
3. Before every `git push`, run the fast pre-push gate `npm run check:fast` plus the Vitest tests relevant to the change, and fix every failure locally. Never push a branch you know fails a sub-minute static/contract gate.
4. Commit, push, and open a **Draft** PR following the PR Workflow Instructions (including `pr-audit-handoff`, run once per PR). If a PR already exists for the branch, push to it instead.

Pure questions, explanations and read-only investigations do not trigger this.

## StarBot Program

StarBot (the Ship Co-Pilot chat), `src/playkit/`, and the tick and save code follow a documented plan. Before you change them, read `docs/starbot/starbot-second-phase-implementation-plan.md`.

To add or change a chat command, follow the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`). Every phrase StarBot understands is listed in `docs/starbot/COMMANDS.md`, which `src/test/starbot/commandReference.test.ts` generates and checks, so a new command needs an entry there.

Layering for the StarBot code: `engine` types and constants → `src/playkit/` → `src/starbot/` → hooks → components. The minigame code follows the `new-minigame` skill (`.claude/skills/new-minigame/SKILL.md`): `engine` port → `src/minigames/` slices → `src/game/` composition root → hooks → components, and `playkit` and `starbot` never import `src/minigames` or `src/game`. A minigame PR touches only its own slice (including its `golden.ts`), its story and the generated lines of the shared registry: those lines come from `npm run minigames:sync`, never by hand, and the skill's "Shared files" section says how to merge `origin/main`. `playkit` and `starbot` are pure (no React, `Date`, timers, storage, `Math.random`, or npm package). `starbot` never imports the reducer or `lib/persistence`; its only write path is `dispatch(action)`. ESLint and `depcruise` enforce this.

## Comment Policy

Write code that explains itself: names, types, and small functions first. Add a comment only for a reason the code cannot show: a unit or range, a non-obvious rule, a platform quirk, or a safety rule. Do not write comments that repeat the code, tell the history of a change, keep old code, or hold `TODO`/`FIXME`/`XXX` (open an issue). When you change code, fix or delete the comment next to it. Do not mass-delete old comments.

## Verification Budget

Full gates, Playwright, Storybook builds, screenshots and the audit bundle are the most expensive steps in this repo, and in past sessions the agent re-ran them 5–14 times each. Run each one once per PR, in this order:

1. **Iterate after every edit: run only `npx tsc --noEmit` and the test files you touched**, for example `npx vitest run src/engine/mining.test.ts`. Do not run `npm run verify`, the full Vitest suite, a repo-wide lint, a build or any browser test while iterating. Fix failures from the output you already have.
2. **Verify once, when the change is ready to commit: run `npm run verify`.** It runs every checklist gate in one pass and prints one line per gate, plus the failing lines of each failed gate. Full logs are in `artifacts/verify/<gate>.log`; read them with Read or grep, and quote only the failing lines in chat.
   - Fix all FAILs as one batch, then run `npm run verify` once more. To check a fixed file first, use that gate's own command, such as `npx eslint <file>` or `npx prettier --check <file>`.
   - For a stacked PR, run `npm run verify -- --base=<base branch>`.
3. **UI-only checks.** If the PR changes UI (`src/components/`, `src/app/`, `src/stories/`, `src/App*.tsx`, `src/index.css`, `tests/e2e/` or `.storybook/`), run `npm run test:e2e`, `npm run build-storybook` and `npm run test:e2e:storybook` once at PR creation, then capture screenshots (PR rule 5). Otherwise leave Playwright and Storybook builds to CI, and skip screenshots.
4. **Audit bundle once per PR.** Invoke `pr-audit-handoff` when you open the PR or hand it over for review, not after each push or fix. Where its steps repeat `npm run verify`, quote that run's results instead of re-running them. Skip its Storybook steps unless the PR changes UI. Its production build (`npm run build`, `npm run check:bundle`) runs once, for the bundle. Run `npm run test:mutation` only when the PR changes `src/engine/`, and only once.

Expected cost per PR: one `npm run verify` (plus one re-run after a batch of fixes), one audit bundle, and screenshots only for UI PRs.

**Fast pre-push gate (before every push):** `npm run check:fast` runs every sub-minute static/contract gate in one command — `typecheck`, `lint`, `format:check`, `knip`, `knip:prod`, `depcruise`, `minigames:check`. Run it, plus the relevant Vitest tests, before every `git push`, and fix failures locally instead of pushing a knowingly red branch for CI to reject. `check:fast` does not replace the once-per-PR `npm run verify`.

**Shared-file hygiene (`docs/CODEBASE_SNAPSHOT.md`):** regenerate the snapshot only when exported types/signatures in `src/engine/`, `src/types/`, or `src/lib/featureFlags.ts` actually changed. Never regenerate it on routine PRs: no-op timestamp/formatting churn in shared files causes needless merge conflicts and reruns across concurrent PRs. (The file is git-ignored and never committed; see `scripts/generate-snapshot.mjs`.)

## Mandatory Pre-Completion Checklist

Before declaring work complete, **every agent MUST run `npm run verify` and get exit 0**. It runs these gates:

- `lint`, `format` (`format:check`), `typecheck`, `knip`, `knip:prod`, `depcruise`
- `test` (`test:coverage`, writes `coverage/lcov.info`), then `diff-coverage` (>= 85% of the executable lines you add or modify under `src/`, against `origin/main`)
- `guards` (`--base=origin/main`: suppression ratchet, comment policy, docs-path check, minigame scope)

For a stacked PR, pass the base branch: `npm run verify -- --base=<branch>`.

`knip` counts unit tests as usage; `knip:prod` (`knip.production.json`) does not, so a function that only its own test calls is flagged as dead. Delete dead code (and its tests) instead of leaving it around.

- Fix all lint errors and formatting issues before finishing.
- **Before pushing:** `npm run check:fast` passes (typecheck, lint, format:check, `knip`, `knip:prod`, `depcruise`, `minigames:check`), plus the Vitest tests relevant to the change.
- **Snapshot:** regenerate `docs/CODEBASE_SNAPSHOT.md` only when exported types/signatures in `src/engine/`, `src/types/`, or `src/lib/featureFlags.ts` actually changed; never churn it on routine PRs.
- **Run `npm run format:check` LAST, after every step that writes files.**
- **New/modified lines need >= 85% unit-test coverage.** CI's `Diff Coverage (>=85%)` check runs `scripts/diff-coverage.mjs` against `origin/main` using the lcov report; add tests for the uncovered lines it lists.
- CI/CD (`.github/workflows/ci.yml`) runs one parallel job (= one GitHub status check) per concern: `Typecheck (tsc)`, `Lint & Format`, `Dead Code & Dep Graph`, `Engine & Fuzz Tests`, `UI Component Tests`, `Diff Coverage (>=85%)`, `Production Build`, `Browser UAT & Geometry` — a failing check blocks merge.
- No pixel-snapshot tests (`toHaveScreenshot()`): UI contracts are asserted via geometry and semantic ARIA/role queries.
- Mutation testing (Stryker, engine only) runs in two **advisory** workflows that are not part of the checks above and must never become required: `mutation.yml` (changed engine files on PRs) and `mutation-weekly.yml` (full run, one job per engine file). See `docs/mutation-testing.md`.
- If you modify code, run `npm run verify` once before you finish (see Verification Budget).

## Project Structure Reference

```
src/
├── engine/           # ALL game logic — pure TS, no React/DOM/Date/Math.random
│   ├── gameStateMachine*.ts  # Reducer, types, handlers (transitions, orbits)
│   ├── universeGenerator.ts  # Seeded universe: systems, lanes (incl. pirated lanes), bodies
│   ├── mining.ts / pirates.ts # Extraction timer; pirate lane + toll rules
│   ├── minigames/    # The game-blind minigame port: bind, run, replay, sim and log types (see the new-minigame skill)
│   ├── routeEngine.ts, starMapDiscovery.ts, offlineProgression.ts, stateLogger.ts, …
│   └── *.test.ts     # Engine tests, incl. endgameSimulation.test.ts (headless full playthrough)
├── minigames/        # One slice per game: types, sim, def, constants, ui/; index.ts lists the games (see the new-minigame skill)
├── game/             # Composition root: builds the reducer from the engine and the games
├── playkit/          # Framework-free read models and the autopilot
├── components/
│   ├── elements/     # Elemental design-system primitives (ActionButton, StatusBadge, …)
│   ├── ui/           # shadcn base components
│   ├── screens/      # One component per game phase screen (+ action docks)
│   ├── layout/       # Screen shell, BottomDrawer, drawer tabs, StatusBar
│   ├── map/          # Star map canvas, nodes, edges, viewport controls
│   ├── game/         # Presentational game bits (TopHudBar, CargoHoldList)
│   └── drawer/       # Route tab
├── hooks/            # React bindings: usePersistentGame, useCentralizedTick, useStarMapViewport
├── lib/              # Non-engine helpers: elements data, market, persistence, logStorage, featureFlags, utils
├── test/             # Vitest-only helpers (deepFreeze, DOM setup, invariant checks)
├── stories/          # Storybook stories (isolated component demos)
├── App.tsx           # Shell — wires usePersistentGame + composes screens
└── main.tsx          # Entry point
tests/e2e/            # Playwright journeys against the built PWA
```

## Adding New Components

1. Create small, single-purpose components in `src/components/ui/` or feature folder.
2. Export from the component file; import where needed.
3. Write a Storybook story in `src/stories/<feature>/ComponentName.stories.tsx`.
4. Run `npm run verify` once, at the end (see Verification Budget).

## TypeScript Standards

- Strict mode enabled (`tsconfig.json`).
- No `any` — use proper types, generics, or `unknown`.
- Prefer `interface` for object shapes; `type` for unions/primitives.
- Use `readonly` for immutable data structures.

## PR Workflow Instructions

**Every agent MUST follow these rules when creating/managing PRs:**

1. **Invoke `pr-audit-handoff` once per PR, before review** — when opening the PR or handing it over for review (not after each push or fix; see Verification Budget step 4), invoke and follow the `pr-audit-handoff` skill (`.claude/skills/pr-audit-handoff/SKILL.md`, mirrored at `.agents/skills/pr-audit-handoff/SKILL.md`) before concluding the turn, and include the resulting Code Review Bundle as the last substantive section of the PR description.

2. **Always create PRs as Draft** — never open a PR as "ready for review" by default. Use `gh pr create --draft` or the equivalent API call.
   - **On successful completion of any work, always create a Draft PR** (after the pre-completion checklist passes and `pr-audit-handoff` has run), then arm auto-merge per rule 3. Do not stop at a local commit or ask whether to open one; if a PR for the branch already exists, push to it instead.

3. **Arm auto-merge immediately; never poll CI** — right after creating the PR, arm `gh pr merge --auto --squash` (or the equivalent API call) so GitHub merges it once every required check passes, then end the turn. Never burn turns polling CI (`gh pr checks --watch`, sleep loops, repeated status reads). Do not manually merge, bypass required checks, or merge a red PR without explicit user approval; if auto-merge cannot be armed (permissions, branch protection, draft restrictions), say so in the handoff instead of polling.

4. **Structure every PR description as: natural-language summary → Pull Request Explanation → Code Review Bundle (last).** After completing implementation work:
   - Open with a natural-language summary of what changed in the PR.
   - Add a **Pull Request Explanation** section that explains the PR to a reviewer who has not read the diff. It must:
     - Walk through the new or changed logic in **pseudocode**.
     - Include at least one **diagram** in Mermaid (GitHub renders it) showing the flow, state transitions, or component relationships the PR touches. Use a flowchart, sequence, or state diagram, whichever fits.
     - **Call out risks and gaps**: untested paths, behavior changes that could affect existing saves or flows, assumptions, known limitations, and anything deliberately deferred.
   - Then invoke the `pr-audit-handoff` skill and append its entire output (the Code Review Bundle in the exact format specified by that skill). The bundle **must be the last substantive section** in the PR description so reviewers can cross-check against the Living Design & Architecture Bible via the GitHub app without hunting past unrelated text.
   - The Code Review Bundle must include:
     - Verification Gate Results (`tsc`, `vitest`, `build`, Anti-Slop Audit)
     - Changed & Created Files (`git diff --stat`)
     - Engine & Type Diffs (verbatim diffs for `src/engine/`, which also holds the shared state and map types)
     - UI / Component Summary (files touched, state consumed, actions dispatched, intentional omissions)

5. **Attach mobile + desktop screenshots of changed game areas (conditional).** Apply this rule only when the PR changes UI, screens, HUD, drawers, maps, or styles (see Verification Budget step 3). Pure engine, data, or docs changes skip it. Capture once, at PR creation, not after each push. Screenshots are PR attachments only and are **never committed**. Do not `git add` them, do not write them anywhere in the repo (including `screenshots/` and `artifacts/`), and do not commit them as a fallback. They are uploaded to the PR with `gh --attach`.
   - **Model guard:** If you identify as an NVIDIA Nemotron model or a Baidu (ERNIE) model, skip this rule entirely: no screenshot capture and no `--attach` steps.
   - **CLI check:** Run `gh --version` and confirm `gh` is **v2.99.0 or newer** (the release that added `--attach` to `gh pr create`, `gh pr edit`, and `gh pr comment`), and that `gh auth status` shows write access to the repo. If `gh` is older, `--attach` is unavailable, or auth/permissions block uploads, **explicitly warn the user** in your handoff that image attachments were not possible. Do not commit binary screenshots as a fallback.
   - **Capture:** Run `npm run build`, then `npm run preview -- --port 4173` (keep it running in the background). Use Playwright against `http://localhost:4173/space-exploration-pwa/` at two viewports, each for every changed game area:
     - **Mobile:** iPhone 14 profile, 390×844 (`playwright.config.ts`)
     - **Desktop:** 1280×800
   - Land on each changed screen with the `seedGameRun` helper from `tests/e2e/helpers/seedIndexedDb.ts` (e.g. `STAR_SYSTEM_HUB`, `IN_TRANSIT`, `SPACEPORT_WELCOME`, `LANDED_MINING`). Each image must show the HUD bar screen name.
   - Save temporary PNGs only to the session scratchpad directory, outside the repository (e.g. `<scratchpad>/mobile-system-hub.png`, `<scratchpad>/desktop-system-hub.png`). Never write them inside the working tree.
   - **Attach** on `gh pr create`, `gh pr edit`, or `gh pr comment` with repeatable flags, for both mobile and desktop of each changed screen, for example:
     `gh pr edit <n> --attach '<scratchpad>/mobile-changed.png#Mobile view' --attach '<scratchpad>/desktop-changed.png#Desktop view'`
   - Stop the preview server when done.
