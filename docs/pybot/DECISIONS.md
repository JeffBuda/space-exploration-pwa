# PyBot decision ledger

One row per decision. Never reword a row; add a new row that supersedes it. `Draft` ids (D-01 to D-21)
refer to the original single-file draft.

Tags: **Owner** answered in the 2026-12-16 session. **Draft** locked in the original draft. **Delegated**
the owner deferred to the author. **Proposed** author proposal, not yet put to the owner.

## Decisions

### Scope, isolation and delivery

| ID     | Decision                                                                                                                                  | Tag   | Supersedes |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| PB-001 | Name is PyBot, third agent beside StarBot and AutoBot.                                                                                    | Draft | D-03       |
| PB-002 | Mobile integration comes **last**. Build, prove, test and deploy on desktop Chrome first; the mobile game stays playable throughout.      | Owner |            |
| PB-003 | PyBot code is fenced from the mobile game by a separate slice, a bundle-unchanged proof in CI, and an off-by-default feature flag.        | Owner |            |
| PB-004 | Sequence: hardening, registry, language, runner, reference script, IDE, deploy, then mobile.                                              | Owner |            |
| PB-005 | Acceptance bar: a PyBot reference script wins fixed seeded runs headlessly using only PyBot commands.                                     | Owner |            |
| PB-006 | Design lives in a `docs/pybot/` folder of focused files.                                                                                  | Owner |            |
| PB-007 | PyBot is available from the start of a run; no progression gating. All limits sit in one `PYBOT_LIMITS` constant so tiers can come later. | Owner | D-01       |
| PB-008 | Wins and achievements earned under PyBot count as normal and are labelled "Automated" in the end-game summary.                            | Owner |            |

### Engine and registry

| ID     | Decision                                                                                                                                                                                               | Tag      | Supersedes |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ---------- |
| PB-010 | The reducer must not trust client-computed payloads. This is a bug fix, **Phase 0a**, landed now as independent small PRs.                                                                             | Owner    |            |
| PB-011 | Scripts call player verbs only, never raw `GameAction`s. The host builds every payload from state.                                                                                                     | Owner    | D-09 part  |
| PB-012 | A typed command registry (`COMMANDS ... satisfies Record<GameAction['type'], CommandSpec>`) is the single place that says who may call what. Staged: metadata first, legality and planning move later. | Owner    | D-09 part  |
| PB-013 | Registry metadata includes callers (`ui`, `starbot`, `autobot`, `pybot`), Python binding, risk class and argument schema.                                                                              | Owner    |            |
| PB-014 | Runner is a pure `src/pybot/` slice driven by a thin hook, like AutoBot. The reducer stays language-blind. Replay is the action log.                                                                   | Owner    |            |
| PB-015 | One command per run, stateless run from the top, persisted memory. A command is a returned value, not a side effect.                                                                                   | Owner    | D-08       |
| PB-016 | `src/pybot/` is a pure layer: no React, DOM, `Date`, `Math.random`, timers or runtime npm package. The reducer is injected, never imported.                                                            | Proposed |            |

### When a script runs

| ID     | Decision                                                                                                                                                                      | Tag      | Supersedes   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------ |
| PB-020 | Triggers: a change in the decision fingerprint, plus a heartbeat. Never per `TICK`.                                                                                           | Owner    | D-08 cadence |
| PB-021 | At most one run per distinct `elapsedSeconds` value (AutoBot's guard), which also stops ping-pong loops.                                                                      | Proposed |              |
| PB-022 | Heartbeat default 10 game-seconds, a constant in `PYBOT_LIMITS`, not saved. The owner did not veto it when shown the cost.                                                    | Proposed |              |
| PB-023 | `wake_in()` timer is deferred. A `wakeAt` slot is reserved in saved state so it can be added without a migration.                                                             | Owner    |              |
| PB-024 | Offline: nothing runs while the app is closed. On wake, the offline resolver runs, then the script gets one run with `clock.offline_seconds` set.                             | Owner    |              |
| PB-025 | Arbitration: only one of AutoBot and PyBot is ACTIVE; arming one pauses the other. Any manual or StarBot game action pauses PyBot (captain override); the pill offers Resume. | Owner    |              |

### Minigames and faults

| ID     | Decision                                                                                                                                                 | Tag   | Supersedes |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| PB-030 | PyBot never plays an arcade minigame. It always settles it with the existing seeded d100 assist, and acknowledges the result.                            | Owner | D-10 part  |
| PB-031 | Any fault (runtime error, budget, rejected command) rolls the run back and halts PyBot into FAULT. Per-phase safe-idle is defined in [SPEC.md](SPEC.md). | Owner | D-19       |
| PB-032 | A rejected command is a fault. Validation uses a shadow reducer call, as AutoBot's `changedNothing` guard does today.                                    | Owner |            |
| PB-033 | No `on_error` and no `try/except` in v1. `on_error(err)` is the first ladder step after v1. The owner asked for "the absolute simplest".                 | Owner |            |

### Language

| ID     | Decision                                                                                                                                                                                                    | Tag       | Supersedes |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------- |
| PB-040 | Strict dialect: every accepted program is valid CPython 3.12 with identical results (host values stubbed). Unmatchable cases reject or fault.                                                               | Owner     |            |
| PB-041 | Parser is generated by **Peggy** from a grammar file; the generated parser is committed. VM is custom TypeScript. No runtime npm dependency.                                                                | Owner     | D-02       |
| PB-042 | Parse wide, run narrow. Unsupported constructs become named nodes with plain-English messages. A typed allowlist says what the VM runs.                                                                     | Delegated | D-13 part  |
| PB-043 | v1 runs: assignment, `+=` family, `if/elif/else`, `while`, `for`, `def`/`return` with recursion, `break/continue/pass`, operators, `in/not in`, tuple unpacking, calls, indexing, list/dict/tuple literals. | Delegated | D-04       |
| PB-044 | Deferred to the ladder: keyword args and defaults, comprehensions, ternary, lambda, f-strings, generator expressions, slicing, chained comparison.                                                          | Owner     |            |
| PB-045 | Integers are checked doubles. Any result outside +/-(2^53 - 1) faults with an `OverflowError`.                                                                                                              | Owner     |            |
| PB-046 | Real `tuple` type, distinct from `list`.                                                                                                                                                                    | Proposed  | D-11 part  |
| PB-047 | Telemetry values are read-only records with dot access (`ship.energy`).                                                                                                                                     | Owner     |            |
| PB-048 | Whitelisted `import random` and `import math` (and `from ... import`). Every other import is rejected.                                                                                                      | Owner     | D-13 part  |
| PB-049 | `random` is CPython-exact MT19937 with `random()`, `uniform`, `randint`, `randrange`, `choice`, `shuffle`, `sample`. No `seed()`. State saved with the run.                                                 | Owner     |            |
| PB-050 | Extra builtins: `any`, `all`, `zip`, `reversed`, `list`, `dict`, `tuple`, and str methods (`join split upper lower strip startswith endswith replace`).                                                     | Owner     | D-12       |
| PB-051 | Memory is JSON-only: `None`, `bool`, `int`, `float`, `str`, `list`, `dict` with `str` keys. Anything else faults at the assignment.                                                                         | Owner     | D-17       |
| PB-052 | No tab characters. Four-space indentation is inserted by the editor; paste converts tabs.                                                                                                                   | Proposed  |            |
| PB-053 | Budget is 10,000 VM instructions per run. Call depth 64, 10,000 collection allocations per run and 64 KB memory are unchanged from the draft.                                                               | Owner     | D-18 part  |

### Helpers, state and UI

| ID     | Decision                                                                                                                                                    | Tag   | Supersedes |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| PB-060 | Native TypeScript queries for heavy read-only work, plus a read-only prelude of "step" helpers written in PyBot Python (`survey_step()` and so on).         | Owner | D-09 part  |
| PB-061 | Script library in its own IndexedDB store. Activate copies a size-capped snapshot into the run's save together with memory.                                 | Owner |            |
| PB-062 | Re-activating keeps memory; a visible "Reset memory" button (confirm sheet) clears it.                                                                      | Owner |            |
| PB-063 | No script permissions in v1. Scripts may do anything a player can do. The risk is recorded in [SAFETY.md](SAFETY.md).                                       | Owner |            |
| PB-064 | PyBot gets its own capped console ring. The Captain's Log gets one line per command sent and per fault.                                                     | Owner | D-05 part  |
| PB-065 | Terms: Check, Trial run, Activate, Deactivate. "Spar" and "arm" are retired. In game, Activate runs the static Check; a "Test now" button does a Trial run. | Owner | D-13, D-21 |
| PB-066 | StarBot gets control and status commands only (`pybot status`, `activate`, `deactivate`, `test`, `reset memory`, `list scripts`, `pybot log`).              | Owner |            |
| PB-067 | In-game UI is a Comms peer sub-tab (StarBot, PyBot, Log) and a Star Map status pill, built last. Real tab names are Game, Missions, Hold, Comms, Nav.       | Draft | D-20       |

### IDE

| ID     | Decision                                                                                                                                                             | Tag   | Supersedes |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| PB-070 | PyBotIDE is a separate static site with its own Vite build, deployed to GitHub Pages under `/pybot-ide/`. `src/main.tsx` and the game bundle are untouched.          | Owner | D-16 part  |
| PB-071 | The IDE can start from a new seed or a read-only fork of the live save, and shows two panes: "What the script sees" and a labelled "Engine truth".                   | Owner |            |
| PB-072 | Editor is CodeMirror 6. The IDE is a separate build so the PWA bundle budget does not apply to it. Putting CodeMirror in the PWA is a budget decision at Phase 8.    | Owner | D-06       |
| PB-073 | IDE v1 is editor, Check, Trial run, state viewer and a step runner. Step debugger, fast-forward, replay and seed benchmark are deferred to [ROADMAP.md](ROADMAP.md). | Owner |            |

### Testing

| ID     | Decision                                                                                                                                           | Tag   | Supersedes |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------- |
| PB-080 | Correctness oracle is a committed golden corpus generated once by CPython 3.12, plus a local differential fuzzer.                                  | Owner |            |
| PB-081 | Adversarial corpus, property tests, determinism tests and the acceptance script are required. The multi-day evolutionary fuzz harness is deferred. | Owner | D-07 part  |

### Scope guard (branch prefix and folder isolation)

Requested by the owner during the session: a mechanical rule, in the style of the existing slop guards,
so PyBot work and mobile game work can never share a PR. Full design in
[SAFETY.md](SAFETY.md#scope-guard) and [PLAN.md](PLAN.md#phase-0c-scope-guard-and-lint-rules).

| ID     | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Tag      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| PB-090 | A PR that changes PyBot territory must be on a branch starting `pybot/`. A `pybot/` branch may change only PyBot territory (and diff-limited shared lines). Enforced by a new `scripts/guards/pybotScopeGuard.mjs`.                                                                                                                                                                                                                                                                        | Owner    |
| PB-091 | A branch that does not start `pybot/` may not change PyBot territory, nor lines that mention `pybot` in shared files.                                                                                                                                                                                                                                                                                                                                                                      | Owner    |
| PB-092 | Folder and import rules back the branch rule: nothing outside PyBot territory imports `src/pybot` or `src/pybot-ide`, and `src/pybot` imports no hooks, components, app, game or minigame code. ESLint boundaries plus dependency-cruiser.                                                                                                                                                                                                                                                 | Owner    |
| PB-093 | The only crossing is a `pybot-integration/` branch for Phase 8. The guard allows it only when the **base branch's** `docs/pybot/GATES.md` records gate G2 as approved, so a PR cannot approve itself.                                                                                                                                                                                                                                                                                      | Proposed |
| PB-094 | PyBot territory is `src/pybot/`, `src/pybot-ide/`, `pybot-ide/`, `docs/pybot/`, `scripts/pybot/`, `tests/pybot/` and `vite.pybot-ide.config.ts`. Shared-line files are `package.json`, `package-lock.json`, `vite.config.ts` and `src/engine/commands.ts`.                                                                                                                                                                                                                                 | Proposed |
| PB-095 | Guard and lint changes are protected files, so Phase 0c ships on `guards/` and `lint/` branches. CI judges a PR with the **base branch's** copy of the guard, like the minigame scope guard.                                                                                                                                                                                                                                                                                               | Proposed |
| PB-096 | A bundle-proof check fails CI if any PWA asset in `dist/assets` mentions PyBot before the integration phase.                                                                                                                                                                                                                                                                                                                                                                               | Proposed |
| PB-097 | Supersedes part of PB-094: PyBot territory also holds `playwright.pybot-ide.config.ts`; shared-line files also hold `stryker.config.mjs` and `scripts/mutation-targets.mjs` (lines that mention `pybot`).                                                                                                                                                                                                                                                                                  | Proposed |
| PB-098 | Phase 7 (deploy) must touch two mobile-side files before gate G2: `src/lib/pwaManifest.ts` (a one-line service-worker denylist for `/pybot-ide/`) and `.github/workflows/deploy-pages.yml`. A second crossing kind, `pybot-deploy/`, is allowed only when the base branch's `GATES.md` records **G1** approved, and only for those named files, diff-limited to lines that mention `pybot`. The workflow edit also needs a `guards/` branch (protected file), so it ships as two tiny PRs. | Proposed |
| PB-099 | An engine PR cannot fix PyBot tests it breaks, and a `pybot/` PR cannot change the engine. Breaking engine changes therefore use **expand then contract**: a `pybot/` PR first makes PyBot accept both the old and the new engine shape, then the engine PR lands. The guard's failure message says so.                                                                                                                                                                                    | Proposed |
| PB-100 | Registry entries are **default deny** for PyBot: an entry has an optional `pybot` field (the Python name) on its own line. An engine PR that adds an action leaves it out, so PyBot cannot call the action until a `pybot/` PR adds that one line. This keeps engine PRs free of the word `pybot` and the scope guard workable.                                                                                                                                                            | Proposed |

### Testing and delivery economics

Requested by the owner during the session: there is no budget for human or manual QA, and the plan must say
which Claude model and effort level each story needs on a $20 per month plan. Detail in
[TESTING.md](TESTING.md) and [PLAN.md](PLAN.md#model-and-effort-guide).

| ID     | Decision                                                                                                                                                                                                                                              | Tag      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| PB-082 | No human or manual QA. Every feature is verified by automation only, up a full pyramid: static checks, unit, property, fuzz, differential (CPython), golden, mutation (Stryker), integration, headless acceptance, and Playwright UAT for the IDE.    | Owner    |
| PB-083 | Every story ships its own tests for the new behaviour **and** keeps every earlier test running as the regression suite. A story is not done until its rows in the [TESTING.md feature matrix](TESTING.md#feature-to-test-matrix) exist and pass.      | Owner    |
| PB-084 | Every story in [PLAN.md](PLAN.md) names the model and effort level for its implementer, its test author and its reviewer. Rule: spend the expensive model where no automatic oracle exists, and the cheap model where a machine can check the answer. | Owner    |
| PB-085 | Stryker mutation testing is extended to `src/pybot/**`. It stays advisory and CI-only (the repository rule), but the PyBot stories set a per-file score target and the weekly run reports it.                                                         | Proposed |
| PB-086 | A test written by a model is not trusted on its own. It is accepted only when it also kills mutants, or when it is checked against CPython (golden corpus, differential fuzzer).                                                                      | Proposed |

### Code quality guard

Reviewed interactively with the owner. Full design in [QUALITY.md](QUALITY.md).

| ID     | Decision                                                                                                                                                                                                                   | Tag                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| PB-110 | In `src/pybot-ide` only `useReducer`, `useState` and `useSyncExternalStore` may be used without approval. Every other React hook, plus `memo`, `forwardRef` and context, is a ratcheted zero.                              | Owner                                      |
| PB-111 | `useEffect`, `useLayoutEffect` and `useInsertionEffect` are a ratcheted zero in all PyBot code. Nothing is approved in advance; the owner approves each one.                                                               | Owner                                      |
| PB-112 | An exception is approved by raising a per-file baseline number in `scripts/guards/pybot-ratchet-baseline.json` through a `guards/` PR the owner reviews. Each entry carries a written reason.                              | Owner (mechanism); Proposed (reason field) |
| PB-113 | Non-React PyBot code is a functional core: `const`, `readonly`, no classes or `this`, no mutation of arguments or collections, dispatch by lookup table. One confined meter file holds a run's counters.                   | Owner                                      |
| PB-114 | The functional rules come from `eslint-plugin-functional`, a dev-only dependency added on a `lint/` branch. Fallback if it cannot work with the flat config: local rules in `eslint-rules/`.                               | Owner                                      |
| PB-115 | Faults use exactly one `raise()` in `vm/fault.ts` and one try/catch in `vm/run.ts`. Everywhere else errors are `Result` values.                                                                                            | Owner                                      |
| PB-116 | Imperative mounts (a JSX `ref` callback that creates or destroys something) are counted like effects with a zero baseline. The CodeMirror editor mount is the first expected approval.                                     | Owner                                      |
| PB-117 | Budgets for PyBot code: 40 lines per function, complexity 8, depth 3, 250 lines per file, 4 parameters, no nested ternaries.                                                                                               | Owner                                      |
| PB-118 | Hard zeros in all PyBot code: `eslint-disable` and ts suppressions, `as` and `!`, `any`, and loops outside `src/pybot/vm/**`. The same rules apply to PyBot test files (except as in PB-123).                              | Owner                                      |
| PB-119 | Phase 8: the PyBot driver is a plain function called from the game's existing tick path. Zero new effects, and the game's existing effect baseline does not rise.                                                          | Owner                                      |
| PB-120 | The ratchet counts by TypeScript AST in `scripts/guards/pybotRatchet.mjs` (not by regex), judged against the base branch's baseline.                                                                                       | Proposed                                   |
| PB-121 | The Peggy-generated parser is excluded from lint and counters and is verified by regeneration (`pybot:sync -- --check`).                                                                                                   | Proposed                                   |
| PB-122 | `use` (React 19) and `useId` are allowed without approval: `use` makes effect-free initial loading possible and `useId` gives labels stable ids.                                                                           | Proposed                                   |
| PB-123 | PyBot test files may use `let` and loops, because fixtures need them. Every other hard zero applies to them.                                                                                                               | Proposed                                   |
| PB-124 | Confined exceptions beyond the approved meter and fault boundary: `src/pybot/vm/heap.ts` for Python's mutable lists and dicts (Finding F1 in QUALITY.md), and the IDE shell (`pybot-ide/main.tsx`, `src/pybot-ide/io/**`). | Proposed                                   |

## Open questions

These were **not** put to the owner. Each has a proposal; reply "yes" or change it.

| ID    | Question                                                                                                                                                                                           | Proposal                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| OQ-01 | Entry function name and top-level rules.                                                                                                                                                           | `def main():` with no parameters. Top level may hold `import`, `def` and constants only.                        |
| OQ-02 | May scripts call `TIME_SKIP_CLICK` (the tap-to-accelerate clicker)? One call at max tier skips about 404 s.                                                                                        | No, in v1. It is a human tap mechanic and would bypass pacing.                                                  |
| OQ-03 | What does PyBot do at `END_GAME`?                                                                                                                                                                  | Move to ENDED and stop. `continue_endless()` is not exposed in v1.                                              |
| OQ-04 | Instruction cost table and native query costs.                                                                                                                                                     | Calibrated with benchmarks in Phase 2; start from the table in [LANGUAGE.md](LANGUAGE.md#8-budgets-and-limits). |
| OQ-05 | Source and library limits.                                                                                                                                                                         | 32 KB per script, 2,000 lines, 25 library scripts, 64 KB memory, 200-line console ring.                         |
| OQ-06 | Dict key types.                                                                                                                                                                                    | `str` and `int` only in v1 (Python treats `1`, `1.0` and `True` as one key, a parity trap).                     |
| OQ-07 | Small syntax forms: `is`, chained comparison, triple-quoted strings, hex/octal/binary/underscore numbers.                                                                                          | `is` only as `is None` / `is not None`; the rest unsupported with a message.                                    |
| OQ-08 | Numeric functions: `**`, `round`, `math`.                                                                                                                                                          | `**` integer exponents only; `round(x)` one argument; `math` limited to `floor ceil sqrt fabs inf pi`.          |
| OQ-09 | Telemetry field list. The draft names `size`, `radius`, `mass` and orbital metadata, which are not engine state (only visual, derived from the seed).                                              | Expose only real `CelestialBody` fields plus derived codex values; revisit if the engine gains fields.          |
| OQ-10 | `MINIGAME_ACKNOWLEDGE_RESULT` is `internal` in the intent ledger but PyBot must call it.                                                                                                           | Mark it callable by `pybot` in the registry (StarBot already calls it through its planners).                    |
| OQ-11 | Does an open minigame, or a pending result, ever time out while PyBot is halted?                                                                                                                   | Verify in Phase 3. Safe-idle table in [SPEC.md](SPEC.md) assumes it waits for a human.                          |
| OQ-12 | How AutoBot and PyBot exclusivity is stored.                                                                                                                                                       | A rule in the PyBot activate handler; AutoBot `START_AUTOBOT_CHARTER` is refused while PyBot is ACTIVE.         |
| OQ-13 | Confirm the 10 s heartbeat.                                                                                                                                                                        | 10 s.                                                                                                           |
| OQ-14 | CodeMirror 6 inside the PWA (98 KB gz measured) exceeds the 40 KB lazy-chunk limit.                                                                                                                | Decide at Phase 8: raise the limit for that one chunk, or ship a lighter in-game editor.                        |
| OQ-15 | Deploy coupling: `.github/workflows/deploy-pages.yml` must copy the IDE (protected file, `guards/` branch), and `navigateFallbackDenylist` in `src/lib/pwaManifest.ts` must exclude `/pybot-ide/`. | Land both as tiny PRs before the first IDE deploy; see [IDE.md](IDE.md#deployment).                             |
| OQ-16 | How prelude helpers are named in scope.                                                                                                                                                            | Always in scope without an import, listed in a read-only Library viewer.                                        |
| OQ-17 | Language version stamping and old-save policy.                                                                                                                                                     | `languageVersion` saved with each snapshot; the ladder only adds, so old scripts stay valid.                    |
| OQ-18 | Script import and export.                                                                                                                                                                          | Paste and file download only. No network, no sharing service. Risk accepted per PB-063.                         |
| OQ-19 | What the clipboard dump contains.                                                                                                                                                                  | Source, call stack, memory, last 25 commands, seed and phase; capped at 128 KB.                                 |
| OQ-20 | Number and choice of acceptance seeds.                                                                                                                                                             | Five fixed seeds, chosen when Phase 5 starts.                                                                   |
| OQ-21 | Where the golden generator lives and which Python it pins.                                                                                                                                         | `scripts/pybot/golden.py`, run by `npm run pybot:golden`, CPython 3.12 only.                                    |
| OQ-22 | Confirm PB-098 and PB-099: the `pybot-deploy/` crossing and expand-then-contract for engine changes.                                                                                               | Yes to both; the alternative (one shared exception) weakens the guard.                                          |
| OQ-23 | Which Python builtins and methods exactly. The original draft's D-12 text was not carried into this folder.                                                                                        | The table in [LANGUAGE.md](LANGUAGE.md#5-builtins) is the proposal; entries marked † need an owner glance.      |
| OQ-24 | Does the Pro plan's usage allowance make the model and effort table in PLAN realistic?                                                                                                             | Measure the first two stories, then adjust the table; see [PLAN.md](PLAN.md#model-and-effort-guide).            |
| OQ-25 | Confirm PB-122: `use` and `useId` allowed without approval.                                                                                                                                        | Yes; without `use` the IDE needs an effect to load saved scripts.                                               |
| OQ-26 | Confirm PB-124 (Finding F1): a confined `vm/heap.ts` for mutable Python lists and dicts, and the imperative IDE shell.                                                                             | Yes; a fully immutable heap would copy a dict on every assignment.                                              |
| OQ-27 | Exact `eslint-plugin-functional` options.                                                                                                                                                          | Settled in story S0c-2 by running them over a sample; any loosening comes to the owner with a reason.           |
