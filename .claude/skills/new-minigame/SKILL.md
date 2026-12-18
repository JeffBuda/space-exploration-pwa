---
name: new-minigame
description: Add, tune or fix an arcade minigame in the Space Exploration PWA. Use when asked to create, add or scaffold a minigame, change an existing one, or turn a game idea into a registered, playable, contract-checked game.
---

# Minigames

The code is the documentation. This file says where to look, which commands to run and what the checks enforce. Older design history is in git (`git show a55dcef:docs/minigames/ARCHITECTURE_REVIEW.md`).

## What a game is

- **A pure integer state machine** (`sim.ts`, type `MinigameSim` in `src/engine/minigames/minigame.sim.types.ts`) driven by a seeded config and a log of inputs. The engine replays the log to judge the run, so the result never depends on the screen. The UI only records inputs and draws.
- **One fixed step of 60 Hz** (`MINIGAME.STEPS_PER_SECOND`). The log holds input _changes_ (`{ step, input }`) and must fit `inputBudget` (at most `MINIGAME.MAX_LOG_EVENTS`, 2048). An over-budget log is cut to the budget and judged.
- **Seeded config**: `configFor(key, params)` is a function of the attempt key and the params. Randomness comes from `createScopedRng` and the kit, never `Math.random`.
- **An exact oracle**: `solve(config)` returns a log that wins every key, at the default and at the minimum and maximum of every param.
- **Flip a Quark**: a deterministic d100 roll (`assistThreshold`) offered **only on the Instructions screen**, in the shared CTA stack next to Play, reachable by keyboard and screen reader. It is never offered during play.
- **Outcomes are data**: `outcomes.win` and `outcomes.lose` list `Effect`s from the closed set in `src/engine/minigames/outcome.types.ts`. A game cannot write state; a new effect is an engine change that needs a design review. The engine parks the judged outcome as a held result (`pendingResult`) and applies it only when the player presses Claim and continue on the Results screen (`MINIGAME_ACKNOWLEDGE_RESULT`); the UI never settles a run itself.
- **Params** are integer `ParamSpec`s (label, unit, min, max, default, effect). The Debug tab gets a stepper per param and an export button, and Storybook gets a slider, with no extra code. A debug start is a practice run: it burns no attempt and applies no outcome. **Every value that affects player success or ergonomics is a `ParamSpec`** — durations/countdowns, speeds, sensitivities/tolerances, sizes/counts, frequencies/gaps, and the d100 threshold — so playtesting tunes it in the Developer menu with no code change. A constant may stay hard-coded only if it is render-only (colours, canvas pixels); name such exceptions in the PR. Tunable durations live in the seeded config; the sim's static `maxSteps` ceiling sits at the param maximum. Float knobs are re-expressed as integer percent/step specs, never by widening `ParamSpec`.

## The standard screen pattern: Instructions → Playing → Results

Every run uses the one shared `Screen` shell (`src/components/layout/Screen.tsx`) in three stages, **all fullscreen and chromeless** (no Top HUD, no bottom drawer or desktop deck, no help bar in any stage), owned by the host stage shell (the three-stage standard in `src/minigames/host/README.md`, locked in by `src/minigames/host/registry.standard.test.tsx`). This is the required pattern for new games; existing games migrate to it per game under that standard — do not copy a pre-standard game's ad-hoc briefing or dock.

- **Instructions** (opening screen): the game's instruction descriptor (title, stakes line, body, controls) is the centered content, rendered by the shared host component. The CTA stack pinned under it has exactly two buttons: **Play** (starts the sim clock) and **Flip a Quark** (the d100; shows its threshold). No Back button.
- **Playing**: no CTA dock and **no exit**. The player cannot quit mid-game, so the sim must always end by its visible countdown if the player does nothing (`maxSteps` ceiling at the duration param's maximum; the view shows the remaining countdown, including any extensions the sim grants).
- **Results**: laid out like the end-game card — a green check emblem and SUCCESS (win) or a red cross and FAILED (loss), the final mode as a badge, the game's first `summarizeResult` line as the narrative, then a card of the run's time, the d100 roll vs threshold for a flip, and the remaining summary lines (up to three per-game lines in all). The single button sits under the result, not on the bottom edge, so a fast tapper does not land on it (**Claim and continue** for a live win, **Continue** otherwise); it dispatches `MINIGAME_ACKNOWLEDGE_RESULT` and returns the player to the engine flow. Practice runs show the same three stages; Continue returns to the origin phase applying nothing.

### Layout: fit the viewport, centered

The host mounts every stage in `FullscreenStage` (`src/components/layout/FullscreenStage.tsx`): a column capped at a phone width (`max-w-md`), centered across the viewport and down the height, with `select-none`, no touch callout and `touch-manipulation` so rapid taps never become a text selection or a zoom. A game's view therefore:

- renders a plain column of natural height (no `h-full`, `h-screen`, `sticky` pad or `mt-auto` spacer) that fits **375×667 without scrolling**; size flexible parts from the viewport (`h-[clamp(11rem,40dvh,26rem)]`, `max-w-[min(100%,40dvh)]`), not from a fixed pixel height;
- keeps its primary control close to the middle of the column, never against the bottom edge (a fast tapper's thumb stays on it; the Results button is elsewhere);
- adds no safe-area padding of its own (the stage owns it).

## How a game joins the game

The engine names a situation (a trigger), never a game. A def lists the triggers it answers (`triggers`), its `archetype` (`INTERRUPT`, `GATE`, `ACTIVITY` or `MODIFIER`) and its phase `traits`. Triggers today: `LANE_AMBUSH` and `BODY_LANDING` (`MinigameTrigger` in `src/engine/minigames/minigame.types.ts`). When several games answer one trigger, the seeded key picks one, the same way on every run. The world clock keeps running while a game is on screen. A new game ships with `triggers: []`: wiring a trigger changes live play, so it is a separate owner decision.

## Add a game

1. Pick an id in UPPER_SNAKE_CASE with at least two words, for example `SOLAR_FLARE_DODGE`.
2. `npm run new:minigame -- <ID> "<Title>"`. In about 6 seconds it writes a working starter game (slice, tests, story, fixture), then runs `npm run minigames:sync`: the registry lines are regenerated from the folders, the fixture is recorded, and the game's golden hash is written to its own `golden.ts`.
3. `npm run minigames:check` (about 30 seconds: lint, layering, the contract suite over every game). It must pass before you change anything, and after every file you change.
4. Replace the starter rules one file at a time: types and constants, then the sim and its tests, then the oracle (`solve`), then the UI. Copy the nearest exemplar below. The UI ends as the standard pattern above: an instruction descriptor and `summarizeResult` for the shared screens, a play view with a visible countdown that fits the viewport without scrolling (see Layout below), and every balance value as a `ParamSpec` — never an in-view briefing overlay, start/abort button, or per-game results markup.
5. When a rule change alters a verdict, bump `simRevision` in the def, re-record the fixture with `RECORD_FIXTURE=<ID> npx vitest run src/minigames/fixtures.record.test.ts`, run `npm run minigames:sync` to re-record the golden hash in the slice.
6. Run the checklist in `CLAUDE.md` (`npm run verify`), then add a human playtest note to the PR: touch ergonomics and readability at 390 px, which no check can judge.

## What a slice holds

`src/minigames/<slug>/` (the slug is the id in lower case with dashes):

| File                                                  | Job                                                                                                                               |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `constants.ts`, `types.ts`                            | Numbers and leaf types. A sim may import only these and the kit.                                                                  |
| `params.ts`, `config.ts`                              | The `ParamSpec` list and the seeded config.                                                                                       |
| `sim.ts`                                              | The state machine: `init`, `step`, `isTerminal`, `isWin`, input codec.                                                            |
| `def.ts`                                              | `bindMinigame({...})`: ties the sim, oracle, outcomes and traits together.                                                        |
| instruction descriptor + `summarizeResult` (in `ui/`) | The Instructions-screen copy and up to three Results lines; rendered by the shared host components, never hand-laid-out per game. |
| `fixtures/`                                           | Recorded oracle and idle logs, replayed as a regression test.                                                                     |
| `ui/`                                                 | The view, the controls hook, the painter and view helpers; no logic.                                                              |
| `*.test.ts`, `ui/*.test.tsx`                          | Sim and UI tests. The shared contract is run for you over every game.                                                             |

A story goes in `src/stories/03-Minigames/<PascalName>.stories.tsx` (`sandboxStories(kind)` makes the Playable and Autoplay (oracle) stories). `src/minigames/kit/` (seeded rng, fixed-point math, trig, vectors, collision) and `src/minigames/host/` (the shell that runs any game) are shared: read their READMEs, do not edit them in a game PR.

## What the checks enforce

- **Sim purity**: no `Date`, `Math.random`, DOM, React, `Math.sin` or floats with fractions in a sim; integer state only; a sim imports only constants, types and the kit (ESLint and depcruise).
- **Isolation**: a slice never imports another game, the reducer or `src/game`; only `src/minigames/index.ts` and `ui.index.ts` name a game; the engine never imports a game.
- **Contract suite** (`src/test/minigameContract.ts`, run over every registered game): determinism, terminal state absorbs, the sim ends by `maxSteps`, the codec survives junk input, the log fits the budget, the oracle wins every sampled key at every parameter corner. The host registry contract (`src/minigames/host/registry.standard.test.tsx`) adds the three-stage lock-in per game: non-empty instructions, `summarizeResult` returning 1–3 lines for a held win and at most 3 for a held loss, and the stage shell mounting Instructions (the game's start verb + Flip a Quark) → Playing (no stage CTAs) → Results (Claim and continue acknowledges) with the game's real UI. The browser contract `tests/e2e/minigame-fullscreen.spec.ts` plays every registered game through all three stages at iPhone SE, iPhone 15, iPad portrait and desktop sizes and fails a game that mounts any chrome, scrolls or clips (the game must fit in 375×667 without scrolling), leaves a control covered, sits off-center, or allows text selection.
- **UI**: elemental components only (`@/components/elements/*`), no raw `<button>`, no `setInterval` or `requestAnimationFrame` in a component (use `fixedStepLoop` and `useMinigameRunner`), no ad-hoc timers.
- **Golden hash**: each game has its own `golden.ts` (`<ID>_GOLDEN_HASH`), which changes whenever one of that game's verdicts changes. It needs no decision row: the PR diff and the commit message say why. A game's hash does not move when another game changes.
- **Slow suites**: a `*.slow.test.ts` file runs only with `RUN_SLOW_TESTS=1`. CI and `npm run verify` set it for a change to non-test files under `src/engine/`.
- **Budgets**: replay time per key, save size, bundle size per game chunk, diff coverage of 85%.
- **Accessibility**: Flip a Quark is on offer on the Instructions screen (the first frame), before the clock starts; the game is keyboard operable; a canvas has a polite live region updating at a bounded rate; honor `prefers-reduced-motion`; no flashing above three per second; touch targets at least 44 px. Storybook axe and the geometry specs cover part of this; the playtest covers the rest.

## Shared files

Three registry files are shared by every game. The game lines in them are generated from the folders under `src/minigames/` (`scripts/minigameRegistry.mjs`), sorted by ID with one member per line:

| File                                     | Generated                                                                        | Written by hand         |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ----------------------- |
| `src/engine/minigames/minigame.types.ts` | the `MinigameKind` union, between the `MINIGAME_KINDS` markers                   | the rest of the file    |
| `src/minigames/index.ts`                 | the imports, the `MINIGAME_DEFS` and `MINIGAME_GOLDENS` entries, between markers | the header and the type |
| `src/minigames/ui.index.ts`              | the `MINIGAME_UIS` entries, between the `MINIGAME_UIS` markers                   | the re-export           |

Each game owns its golden hash (`src/minigames/<slug>/golden.ts`). No game shares it, so two game PRs never edit the same line.

Rules:

- Shared lines come only from `npm run minigames:sync`. Never hand-edit, reorder or reformat a generated line. `npm run guards` fails while a generated block is stale.
- Run `git fetch origin` and merge `origin/main` before you recompute a golden hash. `minigames:sync` fetches `origin/main` itself.
- Merge with `git merge origin/main`, never a rebase or a force-push. On a conflict in one of the shared files, take your version (`git checkout --ours -- <file>`), run `npm run minigames:sync`, then run `npm run verify` and commit. If main changed a line outside a generated block, put that line back by hand.

## Scope of a game PR

Outsourced work uses a branch named `game/<slug>`. The scope guard (`scripts/guards/minigameScopeGuard.mjs`) also applies to any PR that edits a game's slice, whatever the branch is called. A game PR may change only:

- `src/minigames/<slug>/**` and `src/stories/03-Minigames/<PascalName>.*`;
- the generated lines for that game in the three registry files (`minigame.types.ts`, `index.ts`, `ui.index.ts`), as `npm run minigames:sync` writes them.

Every other game's files are out of scope for a game PR.

Everything else is out of scope: the kit, the host, the engine, shared tests, scripts, lint, depcruise and ratchet config, `package.json`, CI, another game, and a def's `triggers`. If the game cannot be built inside that scope, **stop and report what you need and why**; do not edit it. Never change a check to make it pass: the guards run from the base branch, so such an edit fails the PR. An owner PR that changes a game together with the shell uses a `shell/` branch.

## Exemplars and anti-exemplars

| Copy this                                                                  | Not this                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `signal-jammer` for discrete input (taps against a wave)                   | A string-key course profile parsed with a regex: use typed `params`    |
| `mining-probe-lander` for held input (thrusters over time)                 | A per-frame input log: log changes only, and stay inside `inputBudget` |
| `fixedStepLoop` and `useMinigameRunner` for timing                         | A `setInterval` or `requestAnimationFrame` in a component              |
| A pure view helper (`jammerView`, `landerView`) for what the painter draws | `Math.sin` or floats in a helper or binding: use integer math          |
| `ActionButton` and the other elemental components                          | A raw `<button>` in a minigame screen                                  |
| `Math.floor` credits, `createScopedRng` for chance                         | Editing the game's `<ID>_GOLDEN_HASH` by hand to turn red green        |

## Play and tune in Storybook

Every game gets a Playable story (the real clock inside `MinigameSandbox`, with a seed and one slider per `ParamSpec`, judged by the game's own `judge`) and an Autoplay (oracle) story. The deployed Storybook serves each story full screen and takes args from the URL, so a phone can tune without a Controls panel:

```text
iframe.html?id=03-minigames-signal-jammer--playable&viewMode=story&args=seed:alpha;tolerancePercent:25
iframe.html?id=03-minigames-mining-probe-lander--playable&viewMode=story&args=gravityPercent:150
```

`npm run minigames:soak` plays the oracle over 1,000 keys and prints idle, random and oracle win rates; a nightly workflow runs it.
