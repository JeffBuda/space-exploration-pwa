# PyBot Remaining Work Handoff

**Date:** 2026-12-21
**Status:** Phases 0a–7 are implemented and open in **PR #401** (`pybot/phases-4-to-7-runner-reference-ide-deploy`, https://github.com/JeffBuda/space-exploration-pwa/pull/401).
**Owner directive:** Finish the remaining PyBot plan today. **No further owner gates or approval pauses are needed** — `G1`, `G2`, and `G3` are all set to `approved` in [GATES.md](GATES.md) in PR #401 so they unlock immediately once PR #401 merges to `main`.

---

## 1. What Is Already Done (through PR #401)

| Phase | Stories                                                                                                                                                                  | Location                                                                                                              | Proof                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 0a–0c | S0a-1..4, S0b-1..2, S0c-1..5                                                                                                                                             | `src/engine/`, `scripts/guards/`, `eslint-rules/pybot.cjs`                                                            | Merged on `main`                                    |
| 1     | S1-1..4 (Grammar, AST, Check, CPython goldens)                                                                                                                           | `src/pybot/{grammar,ast,check}/`                                                                                      | Merged on `main`                                    |
| 2     | S2-1..8 (VM, numbers, collections, builtins, MT19937, limits, diff fuzzer, aliasing)                                                                                     | `src/pybot/vm/`, `src/pybot/check/alias/`                                                                             | Merged on `main`                                    |
| 3     | S3-1..5 (Host projection, 34 verbs, queries, prelude helpers, API contract script)                                                                                       | `src/pybot/{host,verbs,queries,prelude}/`                                                                             | Merged on `main` (small non-PyBot wrap-up below)    |
| 4     | S4-1..3 (Fingerprint, atomic `step()`, safe-idle, arbitration, tick-invariant harness)                                                                                   | `src/pybot/runner/`                                                                                                   | **PR #401** (93 tests)                              |
| 5     | S5-1..2 (`referenceBot.py` wins 118-element `CODEX_VICTORY` on 5 fixed seeds, 0 faults)                                                                                  | `src/pybot/reference/`                                                                                                | **PR #401** (7 tests, pinned hashes)                |
| 6     | S6-1..7 (Full PyBotIDE: CodeMirror, library, seed/save fork, State Viewer, Trial/Step, Fault + 128 KB dump, Reference panel, 16 Playwright UAT incl. zero-exclusion axe) | `src/pybot-ide/`, `tests/pybot/ide/`                                                                                  | **PR #401** (166 unit + 16 Playwright, 352.4 KB gz) |
| 7     | S7-1..4 (Pages deploy workflows, SW denylist, deployed-path SW test, live smoke script, early `/pybot-docs/`)                                                            | `.github/workflows/`, `src/lib/pwaManifest.ts`, `tests/pybot/ide/deployedPath.spec.ts`, `scripts/pybot/smoke-ide.mjs` | **PR #401** + `main`                                |

### First Step Before Starting Remaining Work

1. Mark **PR #401** ready for review and merge it to `main` (squash-merge once CI passes).
2. Pull latest `origin/main` so `G2` and `G3` are `approved` on `origin/main` (required by `scripts/guards/pybotScopeGuard.mjs`, which reads `origin/main:docs/pybot/GATES.md`).

---

## 2. Exact Remaining PR Plan (Fastest Clean Execution)

Because `scripts/guards/protectedConfigGuard.mjs` separates protected guardrail files (`eslint.config.js`, `.dependency-cruiser.cjs`, `scripts/guards/**`) from app/integration code (`pybot-integration/`), the remaining work cleanly takes **2 PRs** (plus an optional 3rd PR for Phase 9 programmable entities):

### PR 1 — Guardrail Unlock (`guards/pybot-phase8-glue-allowlist`, ~15 min)

**Why separate:** `pybot-integration/` branches cannot edit protected guardrail files (`scripts/guards/pybotScopeGuard.mjs` line 172). Do this tiny PR right after PR #401 merges so Phase 8 passes `lint`, `depcruise`, and `check:bundle` on the first run.

**Files to edit:**

1. `.dependency-cruiser.cjs` — populate `PYBOT_GLUE_IMPORTERS` with the Phase 8 mobile-integration entry points (`^src/hooks/pybotDriver\\.ts$`, `^src/lib/pybot(Save|Library)\\.ts$`, `^src/components/layout/drawer/PyBot`, `^src/components/game/PyBot`, `^src/starbot/`), while keeping `src/pybot/` core pure and `src/pybot-ide/` strictly unimported by the mobile game.
2. `eslint.config.js` — mirror the exact same allowlist in `boundaries/element-types` so those Phase 8 glue files may import `src/pybot/` (never `src/pybot-ide/`).
3. `scripts/guards/pybotBundleProof.mjs` and `scripts/check-bundle-budget.mjs` — when `G2` is `approved` in `docs/pybot/GATES.md`, allow `src/pybot/` symbols in the mobile game bundle while continuing to forbid `pybot-ide` / CodeMirror from entering the mobile bundle. Update `scripts/guards/pybotBundleProof.test.mjs` if present.

**Verify & merge:** `npm run check:fast && npx vitest run scripts/guards/` → merge to `main`.

---

### PR 2 — Phase 8 Mobile Integration + Phase 3 Wrap-Up (`pybot-integration/phase-8-mobile-and-stubs`)

On a `pybot-integration/` branch, `pybotScopeGuard.mjs` permits editing **both** PyBot territory and the mobile game (`src/engine/`, `src/playkit/`, `src/hooks/`, `src/components/`, `src/starbot/`, `src/lib/`, `pybot-stubs/`, `tests/e2e/`) in a single PR as long as no protected guardrail file is touched.

#### A. Phase 3 Wrap-Up (unblocked on `pybot-integration/`)

- **`src/playkit/observe.ts` + `src/playkit/types.ts` + `observe.test.ts`:** Add `minigameResultPending: state.minigames.pendingResult !== null`, `minigameAttempt: state.minigames.active?.attempt ?? null`, `finances` (maintenance due, next loan payment due, bankruptcy limit), and loan term details (`activeLoans` summary) to `Observation`.
- **`src/pybot/host/` + `src/pybot/verbs/table.ts` + `src/pybot/prelude/helpers.py`:**
  - Expose `finances` host global, `minigame.result_pending`, and `minigame.attempt`.
  - Move `acknowledge_result()` from `DEFERRED_VERBS` to `VERB_SPECS` (legal when `minigameResultPending === true`, plans `MINIGAME_ACKNOWLEDGE_RESULT`), update `minigame_step()` in `helpers.py`, and run `npm run pybot:sync`.
  - Add `undock()` (`UNDOCK_TO_ORBIT`) to `VERB_SPECS` and [API.md](API.md).
- **`src/engine/commands.ts` + `src/playkit/commandRegistry.test.ts`:** Add `pybot: '<verb>'` lines on all 35 PyBot-callable actions and update the registry parity test charter so `callable` reads `COMMANDS[action].pybot !== undefined`.
- **`pybot-stubs/` + `pybot-stubs/manifest.json` (S3-5 / S7-4 completion):** Run `npm run pybot:manifest`, author typed `.py` stubs in `pybot-stubs/pybot/`, verify `python scripts/pybot/api_contract.py` and `mkdocs build --strict -f mkdocs.pybot.yml` pass.

#### B. S8-1 — Save Slice, Migration & Atomic `PYBOT_STEP` Reducer Action

- **`src/engine/gameStateMachine.types.ts`:** Add optional/defaulted `pybot: PyBotSlice` to `GameState` (language-blind plain JSON types mirroring `PyBotState` from [SPEC.md](SPEC.md#7-state-and-persistence), **zero imports from `src/pybot/`** in `src/engine/`!).
- **`src/engine/gameStateMachine.pybot.ts` + `gameStateMachine.ts`:**
  - Add compound action `PYBOT_STEP { commit, actions? }` that applies `actions` and `commit` atomically (or leaves state unchanged if invalid).
  - Add lifecycle actions: `PYBOT_ACTIVATE`, `PYBOT_PAUSE`, `PYBOT_RESUME`, `PYBOT_DEACTIVATE`, `PYBOT_RESET_MEMORY`.
  - Enforce **captain override** directly in the reducer: any non-passive gameplay action dispatched outside `PYBOT_STEP` pauses an `ACTIVE` PyBot.
  - Enforce **AutoBot exclusivity**: activating either AutoBot or PyBot pauses the other.
  - Transition `ACTIVE` PyBot to `ENDED` on `END_GAME`.
- **`src/lib/pybotSave.ts` + `src/lib/persistence.ts`:** Add `withPybotDefaults` migration (modelled on `src/lib/autobotSave.ts`). Old saves load unchanged; any corrupted/fuzzed `pybot` slice resets safely to `IDLE`.
- **Tests:** Old-save round-trip, fast-check fuzzed `pybot` slice loader resilience, atomic `PYBOT_STEP`, captain override, AutoBot exclusivity.

#### C. S8-2 — Effect-Free Driver (`src/hooks/pybotDriver.ts`)

- **Zero new `useEffect`, zero new hooks** (PB-119, `effectBudget.mjs` must not rise).
- Plain driver function invoked from the existing tick/wake path (same architecture as `src/hooks/autobotDriver.ts` in `src/hooks/useCentralizedTick.ts` and offline progression wake).
- Compiles/caches the active snapshot with `checkSource`, runs `step(state, pybot, deps)` from `src/pybot/runner`, and dispatches `PYBOT_STEP`.
- Writes one summary line per command/fault to Captain's Log and stores detailed console entries in a separate 200-line IndexedDB ring (`pybot-console`).

#### D. S8-3 — Mobile & Desktop In-Game UI

- **No CodeMirror in the mobile PWA** (keep mobile bundle under 500 KB gz): paste/file import + read-only source view with Check diagnostics only.
- **Comms drawer sub-tab bar:** Peer tabs `StarBot` | `PyBot` | `Log`.
  - `PyBot` panel (`src/components/layout/drawer/PyBotTab.tsx`): active script name, status badge, library list (IndexedDB store surviving `RESET_NEW_RUN`), Import by paste/file, Activate / Deactivate / Resume, Test now (Trial run), Reset memory (with `ConfirmAction` sheet), read-only source & Check diagnostics, PyBot console ring.
- **Star Map status pill (`src/components/game/PyBotStatusPill.tsx`):** Mirrors AutoBot's pill (`IDLE`, `RUNNING`, `PAUSED`, `FAULT` with one-tap Resume; text + colour, elemental components only).
- **Stories & tests:** Storybook stories for new components, RTL unit tests, and Playwright UAT on both iPhone (`390×844`) and desktop (`1280×800`) viewports (plus zero console errors & geometry contracts).

#### E. S8-4 — StarBot Control Commands

- Follow `.agents/skills/new-starbot-command/SKILL.md`!
- Add commands: `pybot status`, `pybot activate <name>`, `pybot deactivate`, `pybot test`, `pybot reset memory`, `pybot list scripts`, `pybot log`.
- Update StarBot parser, intent/command dispatcher, unit tests, and regenerate `docs/starbot/COMMANDS.md` via `commandReference.test.ts`.

#### F. S8-5 — Automated Win Attribution

- Mark runs where PyBot sent commands (`pybot.counters.commandsSent > 0` or `pybotAssisted`) with an `"Automated"` badge/label in the end-game summary screen.

#### G. S8-6 — Feature Flag (`src/lib/featureFlags.ts`)

- Add `pybot` feature flag in `src/lib/featureFlags.ts`.
- Ship tests proving that with the flag **off**, zero PyBot UI elements render and existing gameplay is unchanged, and with the flag **on**, all Phase 8 flows work end to end.
- Since owner approved `G3` today, default the flag to **enabled** once all unit, coverage, bundle budget, Storybook, and Playwright E2E checks are green!

---

### PR 3 (Optional — Phase 9 Programmable Entities: S9-1..S9-4)

Confirm with the owner whether Phase 9 (programmable space probes, mining colonies, and game-authored pirate NPCs) is in scope for today or a follow-up:

- **S9-1:** Concrete entity contract in [SPEC.md](SPEC.md#10-future-programmable-entities-phase-9) & [DECISIONS.md](DECISIONS.md) (`ENTITY_CLASSES` registry, per-entity fog, deterministic `seed + entityId` RNG streams, global per-tick budget with deferral, per-entity fault isolation).
- **S9-2:** Programmable space probes (`probeEngine` host + acceptance seed).
- **S9-3:** Programmable automated mining colonies (`colony` host + acceptance seed).
- **S9-4:** Game-authored pirate NPC Python scripts running on the same VM (`pirates` host + acceptance seed).

---

## 3. Guardrail & Token-Efficiency Notes for the Next Agent

1. **Parallelize with Helium subagents on disjoint trees:**
   - Example for PR 2: Subagent 1 (`Gemini Helium (High)`) owns `src/engine/` + `src/lib/pybotSave.ts` + `src/playkit/` (S8-1 + Phase 3 wrap-up); Subagent 2 (`Gemini Helium (Medium)`) owns `src/components/` + Storybook stories (S8-3 + S8-5); Subagent 3 (`Gemini Helium (Medium)`) owns `src/starbot/` (S8-4). Coordinator wires `src/hooks/pybotDriver.ts` (S8-2) + `featureFlags.ts` (S8-6) + Playwright E2E.
2. **PyBot quality ratchet (`scripts/guards/pybotRatchet.mjs`) still applies to `src/pybot/` and `src/pybot-ide/`:**
   - Zero `useEffect`, zero `.sort()` (use `src/pybot/runner/sort.ts`'s `sortedBy`), wrap module-level arrays/objects/sets in `Object.freeze(...)`, max 40 lines/fn, max 250 lines/file, no `as`/`!`/`any`/suppressions.
3. **Mobile game `effectBudget.mjs`:** Do not add any `useEffect` in Phase 8 hooks or components.
4. **Verification budget:** Run targeted tests while iterating; run `npm run check:fast` before every push; run `npm run test:coverage && npm run diff-coverage` (must be >= 85%) and Playwright E2E once before opening the PR. Never run Stryker locally (`CI-only`).
5. **Screenshots:** Capture mobile (`390×844`) and desktop (`1280×800`) screenshots of the new Comms PyBot tab and Star Map pill into the session scratchpad and attach via `gh pr create --attach` (never commit PNGs to git).
6. **Update [PLAN.md](PLAN.md)** Status table in the same PR.
