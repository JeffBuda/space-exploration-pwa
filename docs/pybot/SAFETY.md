# PyBot safety: threat model, reducer audit, sandbox and scope guard

PyBot lets the player's own code drive the game, so the design assumes that code is **buggy, hostile or
pasted from a stranger** (import is paste-only, [OQ-18](DECISIONS.md#open-questions)). It also assumes that
other agents keep changing the engine and the mobile UI while PyBot is built.

## Threat model

| #   | Threat                                                          | Source                      | Defence                                                                                         |
| --- | --------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| T1  | Script tricks the reducer into minting credits, cargo or time   | Script, or any other client | Phase 0a reducer fixes plus scripts that send verbs only (PB-010, PB-011)                       |
| T2  | Infinite loop or huge allocation freezes the page               | Script                      | 10,000 instructions, 10,000 allocations, 64 frames, size caps on every value (LANGUAGE.md)      |
| T3  | Parser bomb (deep nesting, huge source) freezes the page        | Pasted source               | 32 KB / 2,000 line cap, nesting limits, no memoisation, nesting-bomb corpus                     |
| T4  | Script reaches the JavaScript world (eval, prototype, `window`) | Script                      | A tree-walking VM that owns every value; no host objects handed over; `Map`-backed dicts        |
| T5  | Script learns hidden map data                                   | Script                      | Projection built from `observe()`; identical errors for hidden and nonexistent ids              |
| T6  | Two instances give different results (device drift)             | Cross-engine floats, clock  | Integer-only `**`, limited `math`, own float printing, own `random`, no wall-clock in the run   |
| T7  | A fault silently drains the player's money                      | Script bug                  | Fault stops PyBot, shows a pill, logs once; hourly bills keep running (documented, SPEC.md)     |
| T8  | Memory or log growth fills storage                              | Script                      | 64 KB memory, 200-line console ring, one Captain's Log line per command, dump only on request   |
| T9  | PyBot work breaks the mobile game                               | Developer or agent          | Scope guard, import boundaries, bundle proof, feature flag off (below)                          |
| T10 | A game change silently breaks scripts                           | Developer or agent          | Contract tests on registry, `observe()` and the `languageVersion`, regression suite on every PR |
| T11 | Test suite blind spots                                          | Model-written tests         | Golden corpus from CPython, differential fuzzing, mutation testing (TESTING.md)                 |

**Accepted risk [Owner, PB-063]:** there are no per-script permissions. A script can do anything a player
can do, including spending every credit, selling the hold or taking loans. Mitigations that remain: the
always-visible pill, captain override, FAULT stops, an informational Check note that lists the spend and
loan verbs a script uses [Proposed], and the Reset memory button. Scripts may also speed up time without a cap (`skip_time`, [Owner, PB-130]): a script can finish a hop or a mining stretch in a few runs, so pacing becomes the player's choice, and PyBot wins stay labelled "Automated" (PB-008).

## Phase 0 reducer audit

The owner's rule: **the reducer must not trust client-computed actions** (PB-010). Each row below was read
in the source on `main` at `f8e55bd`. The Phase 0a stories fix them as independent bug-fix PRs.

### Verified problems

| Action                                                                | Where                                                           | What it trusts                                                                                                                      | Exploit (a script, a dev tool or a tampered client)                                                             | Fix: verify-and-reject                                                                                                              |
| --------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ENGAGE_WARP`                                                         | `gameStateMachine.transitions.ts:172`                           | `firstLegEnergyCost` and `firstLegSeconds` from the payload (only `> 0` is checked)                                                 | A warp that costs 0.0001 energy and takes 0.0001 s                                                              | The reducer derives the first leg from `activeRoute` and the lane, and rejects a payload that differs                               |
| `ENTER_SPACEPORT`                                                     | `gameStateMachine.transitions.ts:165`                           | `hasSpaceport` from the payload                                                                                                     | Docking at a system that has no port                                                                            | The reducer reads the flag from the universe, not the payload                                                                       |
| `TICK`, `TIME_SKIP_CLICK`                                             | `gameStateMachine.transitions.ts:329`, `transit.ts:96`          | `deltaSeconds` (TICK, any positive number) and `destinationHasSpaceport` (both). `comboTier` is already clamped by `clampComboTier` | Fast-forward any amount of time in one `TICK`; arrive at a fake port                                            | Read the port flag from the universe; bound `deltaSeconds` (the bound must allow a backgrounded tab, decided in S0a-1)              |
| `ACKNOWLEDGE_PIRATE_LOSS`                                             | `gameStateMachine.transit.ts:155`                               | `stolenCargo` and `destinationHasSpaceport`                                                                                         | `{}` skips the toll (an empty object is not nullish); a **negative** quantity is subtracted and so _adds_ cargo | Always derive the toll with `computePirateToll`; ignore the payload                                                                 |
| `ADVANCE_MINING`                                                      | `gameStateMachine.orbits.ts:41`; internal caller `mining.ts:52` | `units`, `elementSymbol`, `atomicNumber`, no phase check                                                                            | Any units of any element into the hold                                                                          | Make it unreachable from outside: the handler requires an internal marker, and the real timer path calls the pure function directly |
| `DEBUG_SET_CREDITS`, `DEBUG_SET_ENERGY`, `DEBUG_SET_BANKRUPTCY_LIMIT` | handler table in `gameStateMachine.ts:260`                      | Any number, no guard                                                                                                                | Set credits and energy to anything                                                                              | Register these handlers only when the composition root enables developer mode                                                       |

### Already safe (kept as the pattern)

| Action            | Why it is safe                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `EXECUTE_TRADE`   | Re-computes the quote and rejects a price that differs (`transitions.ts:259`)              |
| `ACCEPT_CONTRACT` | Re-derives the listing from the fog filter and ignores payload amounts (`contracts.ts:44`) |
| `MINIGAME_SUBMIT` | Judged by replaying the log against the seeded game                                        |

### Not yet audited

`PLOT_ROUTE_NODE`, `SELECT_BODY`, `START_OR_ADVANCE_SCAN`, `SCAN_CURRENT_SYSTEM`, `CHART_FRONTIER_EDGE`,
`APPROACH_LANDING`, `TAKE_OFF`, `UNDOCK_TO_ORBIT`, `COMPLETE_CONTRACT`, `TAKE_LOAN`, `PAYOFF_LOAN`, `BUY_PROBE`,
`LAUNCH_PROBE`, `SAVE_ROUTE_SLOT`, `LOAD_ROUTE_SLOT`, `CONTINUE_ENDLESS_MODE`, `PIRATE_BREACH`,
`TRIGGER_PIRATE_AMBUSH`. Story S0a-4 closes the gap mechanically: a property-based suite sends every action
type with hostile payloads (negative, zero, NaN, Infinity, huge, wrong types, missing fields, unknown ids)
in every phase and asserts the invariants in [TESTING.md](TESTING.md#reducer-hostile-payload-suite).

Constraint: **the game must behave identically for the UI.** Each fix ships with a table test that replays
the payloads the UI really sends (taken from `src/hooks` and `src/components` call sites) and asserts the
same next state as before.

## Sandbox rules

| Rule                                                                                                                                                                                          | Reason                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| The VM has its own value types. No JavaScript object, function, `Map` or array reaches a script, and none comes back.                                                                         | T4                           |
| Script dicts are `Map`s keyed by type and value. A key `__proto__` is just a string key. Saved memory is parsed with `Object.create(null)` shapes and validated field by field.               | T4, prototype pollution (M5) |
| No `eval`, `Function`, `import()`, `Date`, `Math.random`, `fetch`, `localStorage`, `IndexedDB`, `postMessage`, timers or `async` anywhere in `src/pybot/` (lint rule and a source scan test). | T4, T6                       |
| Host records are frozen copies built from `observe()`. They hold no reference to `GameState`.                                                                                                 | T1, T5                       |
| Hidden ids and nonexistent ids give byte-identical error text.                                                                                                                                | T5                           |
| The command is data (`{ verb, args }`). The registry's `plan()` builds the engine action. A script cannot name an action type or give a payload.                                              | T1                           |
| A run can only return a command. Side effects happen after the run, after validation, in the host.                                                                                            | T1, rollback                 |
| Every collection and string has a size cap, checked on creation, so `[0] * 10**9` and `"x" * 10**9` fault at once.                                                                            | T2                           |
| The instruction counter is checked on every node, including inside native helpers (they are charged per item).                                                                                | T2                           |
| `print` and the console are capped per run (20 lines, 200 characters).                                                                                                                        | T8                           |

## Adversarial corpus

A committed set of hostile programs and the exact fault each must produce, run in CI on every PR:

| Group              | Examples                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Loops and size     | `while True: pass`; `[0] * 10**9`; `"x" * 2**40`; a 9,000-deep comprehension of calls; recursion past 64                  |
| Parser bombs       | 10,000 `(`; 5,000 nested `[`; a 40 KB single line; 3,000 `if` blocks nested; 50,000 `+` operators; unterminated strings   |
| Prototype and host | `memory["__proto__"] = ...`; `d["constructor"]`; `ship.__class__`; `ship.__dict__`; `getattr`; `__import__("os")`; `eval` |
| Numbers            | `2**53`; `-(2**53)`; `1/0`; `0.0 ** -1`; `10**400`; `float("inf") - float("inf")` into memory; `int(float("nan"))`        |
| Memory             | tuple, record or function into `memory`; a 70 KB string; a 1,000-key dict of long strings; `memory = {}`                  |
| Command abuse      | return a list, a string, two commands, a stale command variable, `warp` without calling it, an illegal command            |
| Fog                | ids of unrevealed systems and bodies compared against nonexistent ones, byte for byte                                     |
| Determinism        | the same source, state and RNG state run 1,000 times must give identical output                                           |

## Scope guard

**Goal [Owner, PB-090 to PB-096]:** PyBot work and mobile-game work can never share a pull request. A
mechanical rule, in the style of the existing guards (`scripts/guards/minigameScopeGuard.mjs`), run by
`scripts/guards/run.mjs` in CI and in `npm run verify`.

### Branch kinds

| Branch prefix                               | May change                                                                                                               | May not change                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `pybot/`                                    | PyBot territory, plus shared-file lines that mention `pybot`                                                             | Anything else, including engine, components, hooks, lib, minigames, stories  |
| `lint/`, `guards/`, `slop-guard/`           | Guardrail files (already protected); lines that mention `pybot` in them                                                  | PyBot territory                                                              |
| `pybot-deploy/`                             | Only the named deploy files, only lines that mention `pybot-ide`. Needs gate **G1** approved in the base branch [PB-098] | Everything else                                                              |
| `pybot-integration/`                        | The Phase 8 glue set. Needs gate **G2** approved in the base branch [PB-093]                                             | Guardrail files                                                              |
| anything else (`feat/`, `fix/`, `t3/`, ...) | Everything outside PyBot territory                                                                                       | PyBot territory, and any changed line in a shared file that mentions `pybot` |

### Territory and shared files [Proposed, PB-094, PB-097]

| Set                   | Paths                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PyBot territory       | `src/pybot/`, `src/pybot-ide/`, `pybot-ide/`, `docs/pybot/`, `scripts/pybot/`, `tests/pybot/`, `vite.pybot-ide.config.ts`, `playwright.pybot-ide.config.ts`                  |
| Shared-line files     | `package.json`, `package-lock.json`, `vite.config.ts`, `stryker.config.mjs`, `scripts/mutation-targets.mjs`, `src/engine/commands.ts`                                        |
| Phase 8 glue set (G2) | the files listed in the Phase 8 plan: the state slice and migration, the reducer actions, `src/hooks/pybotDriver.ts`, the Comms sub-tab, the Star Map pill, StarBot commands |
| Deploy set (G1)       | `.github/workflows/deploy-pages.yml`, `.github/workflows/manual-deploy-pages.yml`, `src/lib/pwaManifest.ts`                                                                  |

For a shared-line file a `pybot/` branch may only **add or change lines that mention `pybot`**: a new npm
script must be named `pybot...`, a new dependency must be on a small allowlist (`peggy`, `@codemirror/*`,
`@lezer/python`, `fake-indexeddb` if needed), and `stryker.config.mjs` may only gain a `src/pybot/**` glob.
For non-PyBot branches the same files may not gain or lose a line that mentions `pybot` (case-insensitive). The command registry is built for this: each entry's optional `pybot` field sits on its own line and is absent by default (PB-100), so an engine PR that adds an action never has to mention PyBot, and the action stays uncallable by scripts until a `pybot/` PR opts it in.

### Algorithm [Proposed]

```text
guard(base, head, branch):
  kind  = classify(branch)                       # pybot | guardrail | deploy | integration | other
  files = changedFiles(base...head)              # rename-aware
  in_territory = files in PYBOT_TERRITORY
  shared       = files in SHARED_LINE_FILES      # judged line by line from the diff
  rest         = files not in either set
  if kind == other:      fail if in_territory or any shared line mentions pybot
  if kind == pybot:      fail if rest, or any shared changed line does not mention pybot,
                         or a new dependency is not on the allowlist
  if kind == guardrail:  fail if in_territory
  if kind == deploy:     require G1 in base:docs/pybot/GATES.md; fail unless files subset of DEPLOY_SET
  if kind == integration: require G2 in base:docs/pybot/GATES.md; fail if any guardrail file
  report each offending path with the rule it broke and the fix
```

Key properties:

- **The guard judges a PR with the base branch's copy of itself**, and `GATES.md` is read from the base too,
  so a PR cannot weaken the rule or approve its own gate (the same trick as `protectedConfigGuard.mjs`).
- A gate is approved by a PR that edits `docs/pybot/GATES.md` on a `pybot/` branch and is merged by the owner
  (a `CODEOWNERS` entry for that one file is recommended [Proposed]).
- Failure text names the rule and the remedy, for example: "This PR changes `src/engine/gameStateMachine.ts`
  and `src/pybot/vm/eval.ts`. Split it: engine changes go on a non-`pybot/` branch, PyBot changes on
  `pybot/`. If PyBot must adapt to an engine change, land the PyBot side first so it accepts both shapes
  (expand then contract, PB-099)."
- Renames and deletions count as changes to both the old and the new path.
- Only the **diff** matters, not whole files, so a `pybot` word that already exists in a shared file does not
  block an unrelated edit.

### Import rules (backing the branch rule) [PB-092]

| Rule                                                                                                                                                                                                                            | Enforced by                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Nothing outside PyBot territory imports `@/pybot` or `@/pybot-ide`, except the Phase 8 glue allowlist, which starts empty                                                                                                       | ESLint boundaries and depcruise            |
| `src/pybot` imports no hooks, components, app, game, minigames, React, DOM, or npm package. It may import engine types and constants, the command registry, `src/playkit`, `lib/records`, `lib/noop`. The reducer is passed in. | ESLint boundaries and depcruise            |
| `src/pybot-ide` may import `src/pybot`, `components/elements`, `components/ui`, `src/game/gameReducer`, `lib/persistence` (read only), CodeMirror. Nothing imports `src/pybot-ide`.                                             | ESLint boundaries and depcruise            |
| `src/pybot` uses no `Date`, `Math.random`, timer, storage, `fetch`, `eval`, `Function`                                                                                                                                          | ESLint `no-restricted-*`, source scan test |

These rules edit `eslint.config.js` and `.dependency-cruiser.cjs`, which are protected files, so Phase 0c
puts them on a `lint/` branch and the guard on a `guards/` branch
([PLAN.md](PLAN.md#phase-0c-scope-guard-and-lint-rules)).

### Bundle proof [PB-096]

After `npm run build`, a check scans every file in `dist/assets/`, `dist/index.html` and the service worker
precache list for the strings `pybot` and `PyBot` (case-insensitive). Before Phase 8 any hit fails CI. The
deployed IDE sits in `dist/pybot-ide/` and is excluded by path. It makes "the mobile bundle did not change"
a mechanical fact instead of a promise.

### Other safeguards

- **Quality guard files.** `scripts/guards/pybotRatchet.mjs`, `scripts/guards/pybot-ratchet-baseline.json` and the PyBot
  blocks of `eslint.config.js` are guardrail files, so only `guards/` and `lint/` branches edit them. A `lint/`
  branch may also add the one allowlisted lint dev dependency (`eslint-plugin-functional`) to `package.json` and
  `package-lock.json` ([QUALITY.md](QUALITY.md)).
- **Feature flag off.** Phase 8 ships behind a `wip`-readiness flag in `src/lib/featureFlags.ts`, default off
  ([IDE.md](IDE.md#the-in-game-ui-phase-8)).
- **Guard tests.** The guard has its own table-driven tests (TESTING.md) covering each branch kind against
  allowed and forbidden path sets, renames, shared-line diffs and gate states.
- **Caveat.** The branch of the design PR, `t3/pybot-design-spec`, does not start with `pybot/`. That is
  fine because the guard does not exist yet. After Phase 0c lands, edits to `docs/pybot/` need a `pybot/`
  branch.
