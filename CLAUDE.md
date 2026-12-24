# Agent Instructions — Space Exploration PWA

## Code Quality Principles

All code MUST adhere to these principles:

### Engine-First Architecture

**All game logic lives in `src/engine/`; UIs are thin.** More UIs will follow, so anything that decides game outcomes (timers, mining cycles, pirate ambushes and tolls, discovery, economy, victory) is pure engine code driven by actions (`TICK`, `TIME_SKIP_CLICK`, …) and reproducible from the seed. Components and hooks only render engine state and dispatch actions; they never own game-affecting timers or randomness. The engine is game-blind: it never imports a minigame. Each game is a slice in `src/minigames/<game>/` that the composition root `src/game/gameReducer.ts` injects into `createGameReducer`. The headless endgame bot (`src/engine/endgameSimulation.playthrough.test.ts`) must be able to play the whole game using only the engine, `src/playkit/autopilot` and the injected games, with no UI.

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
- `SpeedUpButton` — the shared tap-to-go-faster / time-skip button (⚡ label ×N); tuning lives in `TIME_SKIP_CONFIG` (`src/engine/constants.ts`).

**Rules:**

- Do **NOT** use raw `<button>`, `<select>`, `<input>`, or hand-rolled progress/status/badge markup when an elemental component exists.
- Do **NOT** re-implement button variants, status tones, or progress bars inline with bespoke Tailwind class sets.
- Compose screen components by importing from `@/components/elements/*`. Screen components should be mostly composition; domain-specific logic stays in hooks/lib.
- Use semantic CSS variables (`hsl(var(--primary))`, `var(--sat)`, etc.) and the Tailwind tokens defined in the `@theme` block of `src/index.css` — never hardcode colors or inject `<style>` tags.
- When a new UI primitive is needed, add it to `src/components/elements/` (or `src/components/ui/` as its shadcn base) and write a Storybook story before using it in screens.

### Enforced Budgets (ESLint)

- Components (`src/components/**`): ≤ 150 lines / complexity ≤ 10 / depth ≤ 4 per function (aim for ≤ 60 lines — see Small Single-Purpose Components).
- App & lib functions (excluding stories): ≤ 200 lines / complexity ≤ 20 / depth ≤ 5 per function.
- Storybook demo files: ≤ 400 lines / complexity ≤ 30 / depth ≤ 6 (refactor demos toward shared patterns).
- No `any`, no duplicate imports, no unstable nested components, required `jsx-key`.
- **Strict typed linting:** `strictTypeChecked` + `stylisticTypeChecked` run as errors with `--max-warnings 0`, so there are no warnings to ignore. Use `lookup(record, key)` from `src/lib/records.ts` for `Record<string, T>` lookups that can miss (and `omitKey` instead of `delete`), and `noop` from `src/lib/noop.ts` instead of empty callbacks.
- **Layer boundaries (`boundaries/dependencies`):** components may import engine **types**, `constants.ts` and the pure render-math helpers (`routeEngine`, `systemOrbitLayout`) only; game logic reaches components through hooks/`src/app`. The allowlist lives in `eslint.config.js` (file categories `engine-types`, `engine-constants`, `engine-render-math`). Test files are exempt.

### Protected Guardrail Files

If a lint rule, architecture boundary or slop guard blocks your task on a feature/game/fix branch, **stop and report** rather than editing `eslint.config.*`, `.eslintrc*`, `eslint-rules/**`, `scripts/guards/**`, `scripts/classify-changes.mjs`, `knip.*`, `.dependency-cruiser.*` or `.github/workflows/**` — fix the underlying code/test instead. Those files may only be modified on an approved-prefix branch (`lint/`, `guards/`, `slop-guard/`); `scripts/guards/protectedConfigGuard.mjs` enforces this from the PR's target base branch in CI, so a PR cannot weaken the check against itself.

## Default Workflow for Code-Change Requests

Whenever a prompt implies code changes (a feature, fix, UI tweak, refactor, test or doc-in-repo edit), **always**, without being asked:

1. Implement the change, iterating as described in [Verification Budget](#verification-budget).
2. When the change is complete, run `npm run verify` once locally and fix every FAIL. Do not rely on CI to find them.
3. Before every `git push`, run the fast pre-push gate `npm run check:fast` plus the Vitest tests relevant to the change, and fix every failure locally. Never push a branch you know fails a sub-minute static/contract gate.
4. Commit, push, and open a **Draft** PR following the PR Workflow Instructions (including `pr-audit-handoff`, run once per PR). If a PR already exists for the branch, push to it instead.

Pure questions, explanations and read-only investigations do not trigger this.

## Dev Server & Port Rules (Multi-Agent Safe)

Multiple agents may run concurrently on one machine; a hardcoded port such as Vite's default `5173` will collide.

1. **Background/agent-managed dev servers:** start with `npm run dev:free` (`vite --port 0`, an OS-assigned ephemeral port) instead of `npm run dev` or a hardcoded `--port`. Keep `npm run dev` for single-server/manual use.
2. **Read the printed URL:** parse the actual `http://localhost:<PORT>/` Vite prints to stdout and use that; never guess `5173` (or `4173`/`6006`) is yours.
3. **Clean up:** stop any dev server spawned during a task before concluding the turn, unless explicitly instructed to leave a preview server running.
4. **Separate worktrees:** pair concurrent multi-agent runs with separate git worktrees/branches so agents do not overwrite each other's working-tree changes.

Playwright already follows the same idea: `playwright.config.ts` honours `E2E_PORT` (default `4173`, preview under `/space-exploration-pwa/`) and `playwright.storybook.config.ts` honours `STORYBOOK_PORT` (default `6006`) — set a unique value per agent when running them concurrently.

## StarBot Program

StarBot (the Ship Co-Pilot chat), `src/playkit/`, and the tick and save code follow a documented plan. Before you change them, read the StarBot items (P-02, P-11, P-16, P-17) in `docs/implementation-punchlist.md`.

To add or change a chat command, follow the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`). Every phrase StarBot understands is listed in `docs/starbot/COMMANDS.md`, which `src/test/starbot/commandReference.test.ts` generates and checks, so a new command needs an entry there.

Layering for the StarBot code: `engine` types and constants → `src/playkit/` → `src/starbot/` → hooks → components. The minigame code follows the `new-minigame` skill (`.claude/skills/new-minigame/SKILL.md`): `engine` port → `src/minigames/` slices → `src/game/` composition root → hooks → components, and `playkit` and `starbot` never import `src/minigames` or `src/game`. A minigame PR touches only its own slice (including its `golden.ts`), its story and the generated lines of the shared registry: those lines come from `npm run minigames:sync`, never by hand, and the skill's "Shared files" section says how to merge `origin/main`. `playkit` and `starbot` are pure (no React, `Date`, timers, storage, `Math.random`, or npm package). `starbot` never imports the reducer or `lib/persistence`; its only write path is `dispatch(action)`. ESLint and `depcruise` enforce this.

## PyBot Program

PyBot (in-game Python automation) and PyBot IDE follow `docs/pybot/`. Read `docs/pybot/README.md` and `docs/pybot/PLAN.md` before you change them.

- **Territory:** `src/pybot/`, `src/pybot-ide/`, `pybot-ide/`, `docs/pybot/`, `scripts/pybot/`, `tests/pybot/`, `vite.pybot-ide.config.ts` and `playwright.pybot-ide.config.ts`.
- **Branch kinds:** a PR that changes territory is on a `pybot/` branch and changes none of the engine, components, hooks, lib or minigames. No other branch changes territory. Guardrail files may change only on `lint/`, `guards/` or `slop-guard/` branches. A shared-line file (`package.json`, `vite.config.ts`, `stryker.config.mjs`, `scripts/mutation-targets.mjs`, `src/engine/commands.ts`) takes PyBot lines only on a `pybot/` branch, and other branches may not gain or lose a line that mentions `pybot`.
- **Scope:** `src/pybot/` is pure. Nothing outside imports it before the Phase 8 integration, and no PyBot reference reaches the mobile game before gate G2 in `docs/pybot/GATES.md`.
- **Tests:** every PyBot story ships automated tests across the pyramid in `docs/pybot/TESTING.md`. There is no manual QA.
- **Quality:** PyBot core is a functional core. It has no `useEffect` or other unapproved hook, and no `as`, `!`, suppression or mutation outside the confined files in `docs/pybot/QUALITY.md`. The owner approves each exception through a `guards/` PR that changes `scripts/guards/pybot-ratchet-baseline.json`.
- **Enforcement:** ESLint and `depcruise` enforce the import and quality rules. The branch-kind rule is enforced by `scripts/guards/pybotScopeGuard.mjs` (PLAN.md S0c-1).

## Comment Policy

Write code that explains itself: names, types, and small functions first. Add a comment only for a reason the code cannot show: a unit or range, a non-obvious rule, a platform quirk, or a safety rule. Do not write comments that repeat the code, tell the history of a change, keep old code, or hold `TODO`/`FIXME`/`XXX` (open an issue). When you change code, fix or delete the comment next to it. Do not mass-delete old comments.

## Verification Budget

Full gates, Playwright, Storybook builds, screenshots and the audit bundle are the most expensive steps in this repo, and in past sessions the agent re-ran them 5–14 times each. Run each one once per PR, in this order:

1. **Iterate after every edit: run only `npx tsc --noEmit` and the test files you touched**, for example `npx vitest run src/engine/mining.test.ts`. Do not run `npm run verify`, the full Vitest suite, a repo-wide lint, a build or any browser test while iterating. Fix failures from the output you already have.
2. **Verify once, when the change is ready to commit: run `npm run verify`.** It runs the static gates first, then the tests, and prints one line per gate plus the failing lines of each failed gate. A gate that already passed on the same git tree prints `cached` and is not rerun. Full logs are in `artifacts/verify/<gate>.log`, and `artifacts/verify/summary.json` lists every gate and each failing test name; read them with Read or grep, and quote only the failing lines in chat.
   - Fix all FAILs as one batch, then run `npm run verify` once more. To check a fixed file first, use that gate's own command, such as `npx eslint <file>` or `npx prettier --check <file>`.
   - For a stacked PR, run `npm run verify -- --base=<base branch>`.
3. **UI-only checks.** If the PR changes UI (`src/components/`, `src/app/`, `src/stories/`, `src/App*.tsx`, `src/index.css`, `tests/e2e/` or `.storybook/`), run `npm run test:e2e`, `npm run build-storybook` and `npm run test:e2e:storybook` once at PR creation, then capture screenshots (PR rule 5). Otherwise leave Playwright and Storybook builds to CI, and skip screenshots.
4. **Audit bundle once per PR.** Invoke `pr-audit-handoff` when you open the PR or hand it over for review, not after each push or fix. Where its steps repeat `npm run verify`, quote that run's results instead of re-running them. Skip its Storybook steps unless the PR changes UI. Its production build (`npm run build`, `npm run check:bundle`) runs once, for the bundle. Never run mutation tests locally during PR development — `npm run test:mutation` runs only in CI (the advisory `mutation.yml` / `mutation-weekly.yml` workflows) to save local compute; in the bundle, report it as CI-only.

Expected cost per PR: one `npm run verify` (plus one re-run after a batch of fixes), one audit bundle, and screenshots only for UI PRs.

**Fast pre-push gate (before every push):** `npm run check:fast` runs the static gates in one command — `typecheck`, `lint`, `format:check`, `knip`, `knip:prod`, `depcruise`, `guards`. It shares `verify`'s memo, so a gate that already passed on the current tree is not rerun by `verify`. Run it, plus the relevant Vitest tests, before every `git push`, and fix failures locally instead of pushing a knowingly red branch for CI to reject. `check:fast` does not replace the once-per-PR `npm run verify`.

**Flaky tests under load (CI fallback):** if `npm run verify` fails only on tests that time out or flake, and the machine is under load (other agents, a second verify run, or a test that passes when run alone but fails in the full suite), do not keep re-running verify locally. Push a Draft PR right away, then watch its CI checks with `watch_pull_request` until they finish. CI is the alternative verification for that run: the PR description must say which local gates passed, which test failed and why it was judged flaky, and link the CI run. Auto-merge may still be armed, because it merges only after every required check passes; never merge a PR with a red required check, and never mark it ready for review without the user's approval.

**Test budgets:** property tests (fast-check) run `PROPERTY_RUNS` cases each, 25 by default and 1,000 in the nightly job (`src/test/propertyBudget.ts`). Wall-clock assertions are `[perf]` tests: they run only with `npm run test:perf` (`PERF_TESTS=1`), never in the default suites. Full-game playthroughs (`*.playthrough.test.ts`: the endgame bot and the chat-only win) are not in pull request or push CI. The nightly Playthroughs workflow runs them with `RUN_PLAYTHROUGHS=1`; run one locally with `RUN_PLAYTHROUGHS=1 npx vitest run <file>`.

**Shared-file hygiene (`docs/CODEBASE_SNAPSHOT.md`):** regenerate the snapshot only when exported types/signatures in `src/engine/`, `src/types/`, or `src/lib/featureFlags.ts` actually changed. Never regenerate it on routine PRs: no-op timestamp/formatting churn in shared files causes needless merge conflicts and reruns across concurrent PRs. (The file is git-ignored and never committed; see `scripts/generate-snapshot.mjs`.)

## Mandatory Pre-Completion Checklist

Before declaring work complete, **every agent MUST run `npm run verify` and get exit 0**. It runs these gates:

- `lint`, `format` (`format:check`), `typecheck`, `knip`, `knip:prod`, `depcruise`
- `test` (`test:coverage`, writes `coverage/lcov.info`), then `diff-coverage` (>= 85% of the executable lines you add or modify under `src/`, against `origin/main`)
- `guards` (`--base=origin/main`: suppression ratchet, effect budget, comment policy, docs-path check, minigame scope)

For a stacked PR, pass the base branch: `npm run verify -- --base=<branch>`.

`knip` counts unit tests as usage; `knip:prod` (`knip.production.json`) does not, so a function that only its own test calls is flagged as dead. Delete dead code (and its tests) instead of leaving it around.

### Docs-Only Changes (Documentation Only)

One shared definition (`scripts/classify-changes.mjs`, the same classifier CI uses): a change is documentation-only when at least one file changed and no file falls in a code category — in practice Markdown (`.md`), `docs/**`, `screenshots/**` and agent-skill trees (`.claude/**`, `.agents/**`). Test, script, config and workflow files are never documentation-only.

- `npm run verify` detects this case against `--base` (default `origin/main`) and runs only the very minimum gates: `format` (`format:check`) and `guards`. Skip lint, typecheck, knip, depcruise, tests/coverage and builds: documentation cannot affect them. `npm run verify -- --full` forces every gate.
- In CI the classifier gates the heavy steps the same way: documentation-only PRs skip them but every required-check job still reports success. (CI's fast path also skips format/guards/secret-scan; the local minimum above is deliberately stricter.)
- Any doubt runs the full suite: an empty diff, an unresolvable base, or one code-category file means NOT documentation-only. Detection fails safe towards more checks, never fewer.
- Note it is `npm run verify`, not `npx verify` (that would fetch an unrelated public package).

- Fix all lint errors and formatting issues before finishing.
- **Before pushing:** `npm run check:fast` passes (typecheck, lint, format:check, `knip`, `knip:prod`, `depcruise`), plus the Vitest tests relevant to the change.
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
│   └── *.test.ts     # Engine tests, incl. endgameSimulation.playthrough.test.ts (headless full playthrough)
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

3. **Arm auto-merge immediately; never poll CI** — right after creating the PR, arm `gh pr merge --auto --squash` (or the equivalent API call) so GitHub merges it once every required check passes, then end the turn. **Before arming:** if `origin/main` moved since the branch forked, update the branch first and re-run `npm run check:fast` plus the relevant tests — green checks on a stale head prove nothing about the combined tree (this is how `main` went red on 2026-12-15; see punchlist P-00 in `docs/implementation-punchlist.md`). Never burn turns polling CI (`gh pr checks --watch`, sleep loops, repeated status reads). Do not manually merge, bypass required checks, or merge a red PR without explicit user approval; if auto-merge cannot be armed (permissions, branch protection, draft restrictions), say so in the handoff instead of polling.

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
     - **Mobile:** iPhone 15 profile, 393×852 (`playwright.config.ts`)
     - **Desktop:** 1280×800
   - Land on each changed screen with the `seedGameRun` helper from `tests/e2e/helpers/seedIndexedDb.ts` (e.g. `STAR_SYSTEM_HUB`, `IN_TRANSIT`, `SPACEPORT_WELCOME`, `LANDED_MINING`). Each image must show the HUD bar screen name.
   - Save temporary PNGs only to the session scratchpad directory, outside the repository (e.g. `<scratchpad>/mobile-system-hub.png`, `<scratchpad>/desktop-system-hub.png`). Never write them inside the working tree.
   - **Attach** on `gh pr create`, `gh pr edit`, or `gh pr comment` with repeatable flags, for both mobile and desktop of each changed screen, for example:
     `gh pr edit <n> --attach '<scratchpad>/mobile-changed.png#Mobile view' --attach '<scratchpad>/desktop-changed.png#Desktop view'`
   - Stop the preview server when done.
