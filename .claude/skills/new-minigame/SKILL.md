---
name: new-minigame
description: Add, tune or fix an arcade minigame in the Space Exploration PWA. Use when asked to create, add or scaffold a minigame, change an existing one, or turn a game idea into a registered, playable, contract-checked game.
---

# Minigames

The code is the documentation. This file says where to look, which commands to run and what the checks enforce. Older design history is in git (`git show a55dcef:docs/minigames/ARCHITECTURE_REVIEW.md`); the decisions are rows D-031 to D-051 in `docs/starbot/DECISIONS.md`.

## What a game is

- **A pure integer state machine** (`sim.ts`, type `MinigameSim` in `src/engine/minigames/minigame.sim.types.ts`) driven by a seeded config and a log of inputs. The engine replays the log to judge the run, so the result never depends on the screen. The UI only records inputs and draws.
- **One fixed step of 60 Hz** (`MINIGAME.STEPS_PER_SECOND`). The log holds input _changes_ (`{ step, input }`) and must fit `inputBudget` (at most `MINIGAME.MAX_LOG_EVENTS`, 2048). An over-budget log is cut to the budget and judged.
- **Seeded config**: `configFor(key, params)` is a function of the attempt key and the params. Randomness comes from `createScopedRng` and the kit, never `Math.random`.
- **An exact oracle**: `solve(config)` returns a log that wins every key, at the default and at the minimum and maximum of every param.
- **An assist from the first frame**: a deterministic d100 roll (`assistThreshold`) in the `AssistDock`, reachable by keyboard and screen reader.
- **Outcomes are data**: `outcomes.win` and `outcomes.lose` list `Effect`s from the closed set in `src/engine/minigames/outcome.types.ts`. A game cannot write state; a new effect is an engine change that needs a design review.
- **Params** are integer `ParamSpec`s (label, unit, min, max, default, effect). The Debug tab gets a stepper per param and an export button, and Storybook gets a slider, with no extra code. A debug start is a practice run: it burns no attempt and applies no outcome.

## How a game joins the game

The engine names a situation (a trigger), never a game. A def lists the triggers it answers (`triggers`), its `archetype` (`INTERRUPT`, `GATE`, `ACTIVITY` or `MODIFIER`) and its phase `traits`. Triggers today: `LANE_AMBUSH` and `BODY_LANDING` (`MinigameTrigger` in `src/engine/minigames/minigame.types.ts`). When several games answer one trigger, the seeded key picks one, the same way on every run. The world clock keeps running while a game is on screen. A new game ships with `triggers: []`: wiring a trigger changes live play, so it is a separate owner decision.

## Add a game

1. Pick an id in UPPER_SNAKE_CASE with at least two words, for example `SOLAR_FLARE_DODGE`.
2. `npm run new:minigame -- <ID> "<Title>"`. In about 6 seconds it writes a working starter game (slice, tests, story, fixture), adds it to the three lists (the kind union, `MINIGAME_DEFS` in `src/minigames/index.ts`, `MINIGAME_UIS` in `src/minigames/ui.index.ts`), re-records `MINIGAME_GOLDEN_HASH` and adds the decision row.
3. `npm run minigames:check` (about 30 seconds: lint, layering, the contract suite over every game). It must pass before you change anything, and after every file you change.
4. Replace the starter rules one file at a time: types and constants, then the sim and its tests, then the oracle (`solve`), then the UI. Copy the nearest exemplar below.
5. When a rule change alters a verdict, bump `simRevision` in the def, re-record the fixture with `RECORD_FIXTURE=<ID> npx vitest run src/minigames/fixtures.record.test.ts` and the golden hash with `UPDATE_GOLDEN=1 npx vitest run src/lib/minigameGolden.test.ts`, and add a decision row.
6. Run the checklist in `CLAUDE.md` (`npm run verify`), then add a human playtest note to the PR: touch ergonomics and readability at 390 px, which no check can judge.

## What a slice holds

`src/minigames/<slug>/` (the slug is the id in lower case with dashes):

| File                         | Job                                                                        |
| ---------------------------- | -------------------------------------------------------------------------- |
| `constants.ts`, `types.ts`   | Numbers and leaf types. A sim may import only these and the kit.           |
| `params.ts`, `config.ts`     | The `ParamSpec` list and the seeded config.                                |
| `sim.ts`                     | The state machine: `init`, `step`, `isTerminal`, `isWin`, input codec.     |
| `def.ts`                     | `bindMinigame({...})`: ties the sim, oracle, outcomes and traits together. |
| `fixtures/`                  | Recorded oracle and idle logs, replayed as a regression test.              |
| `ui/`                        | The view, the controls hook, the painter and view helpers; no logic.       |
| `*.test.ts`, `ui/*.test.tsx` | Sim and UI tests. The shared contract is run for you over every game.      |

A story goes in `src/stories/03-Minigames/<PascalName>.stories.tsx` (`sandboxStories(kind)` makes the Playable and Autoplay (oracle) stories). `src/minigames/kit/` (seeded rng, fixed-point math, trig, vectors, collision) and `src/minigames/host/` (the shell that runs any game) are shared: read their READMEs, do not edit them in a game PR.

## What the checks enforce

- **Sim purity**: no `Date`, `Math.random`, DOM, React, `Math.sin` or floats with fractions in a sim; integer state only; a sim imports only constants, types and the kit (ESLint and depcruise).
- **Isolation**: a slice never imports another game, the reducer or `src/game`; only `src/minigames/index.ts` and `ui.index.ts` name a game; the engine never imports a game.
- **Contract suite** (`src/test/minigameContract.ts`, run over every registered game): determinism, terminal state absorbs, the sim ends by `maxSteps`, the codec survives junk input, the log fits the budget, the oracle wins every sampled key at every parameter corner.
- **UI**: elemental components only (`@/components/elements/*`), no raw `<button>`, no `setInterval` or `requestAnimationFrame` in a component (use `fixedStepLoop` and `useMinigameRunner`), no ad-hoc timers.
- **Golden hash**: `MINIGAME_GOLDEN_HASH` changes whenever a verdict changes and needs a new decision row in the same PR.
- **Budgets**: replay time per key, save size, bundle size per game chunk, diff coverage of 85%.
- **Accessibility**: the assist is on offer from the first frame; the game is keyboard operable; a canvas has a polite live region updating at a bounded rate; honor `prefers-reduced-motion`; no flashing above three per second; touch targets at least 44 px. Storybook axe and the geometry specs cover part of this; the playtest covers the rest.

## Scope of a game PR

Outsourced work uses a branch named `game/<slug>`. The scope guard (`scripts/guards/minigameScopeGuard.mjs`) also applies to any PR that edits a game's slice, whatever the branch is called. A game PR may change only:

- `src/minigames/<slug>/**` and `src/stories/03-Minigames/<PascalName>.*`;
- the registration lines for that game: the kind union in `src/engine/minigames/minigame.types.ts`, `src/minigames/index.ts` and `src/minigames/ui.index.ts` (added lines that name the game);
- the golden hash line in `src/lib/minigameGolden.ts` and a new row in `docs/starbot/DECISIONS.md`;
- `docs/CODEBASE_SNAPSHOT.md`.

Everything else is out of scope: the kit, the host, the engine, shared tests, scripts, lint, depcruise and ratchet config, `package.json`, CI, another game, and a def's `triggers`. If the game cannot be built inside that scope, **stop and report what you need and why**; do not edit it. Never change a check to make it pass: the guards run from the base branch, so such an edit fails the PR. An owner PR that changes a game together with the shell uses a `shell/` branch.

## Exemplars and anti-exemplars

| Copy this                                                                  | Not this                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `signal-jammer` for discrete input (taps against a wave)                   | A string-key course profile parsed with a regex: use typed `params`    |
| `mining-probe-lander` for held input (thrusters over time)                 | A per-frame input log: log changes only, and stay inside `inputBudget` |
| `fixedStepLoop` and `useMinigameRunner` for timing                         | A `setInterval` or `requestAnimationFrame` in a component              |
| A pure view helper (`jammerView`, `landerView`) for what the painter draws | `Math.sin` or floats in a helper or binding: use integer math          |
| `ActionButton` and the other elemental components                          | A raw `<button>` in a minigame screen                                  |
| `Math.floor` credits, `createScopedRng` for chance                         | Editing `MINIGAME_GOLDEN_HASH` by hand to turn red green               |

## Play and tune in Storybook

Every game gets a Playable story (the real clock inside `MinigameSandbox`, with a seed and one slider per `ParamSpec`, judged by the game's own `judge`) and an Autoplay (oracle) story. The deployed Storybook serves each story full screen and takes args from the URL, so a phone can tune without a Controls panel:

```text
iframe.html?id=03-minigames-signal-jammer--playable&viewMode=story&args=seed:alpha;tolerancePercent:25
iframe.html?id=03-minigames-mining-probe-lander--playable&viewMode=story&args=gravityPercent:150
```

`npm run minigames:soak` plays the oracle over 1,000 keys and prints idle, random and oracle win rates; a nightly workflow runs it.
