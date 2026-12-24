# Phase 1 Probe UI — Implementation Plan

Status: **planned, not started.** This file is the handoff for any agent implementing the Phase 1
Probe UI. Follow the PR sequence in order. Each PR has its own gates and must merge before the next
one starts, because later PRs read state that earlier PRs create.

## 1. Decisions already made (owner answers)

| Topic                                        | Decision                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Recall / Retire buttons                      | **Do not build the UI at all** for now. No hidden or disabled placeholder. The engine has no `RECALL` / `RETIRE` action.                                                                                                                                                                                                                               |
| Lost / Retired filter and full probe history | **Wait for the precursor PR (PR-0).** The engine keeps only `latestRetiredProbeNotice`, and per-probe logs are capped at `PROBE_LOG_MAX_ENTRIES` (100). Every NPC will need a complete activity log later, so PR-0 adds it in the engine and IndexedDB.                                                                                                |
| Probe editor                                 | **Reuse the existing `PyBotCodeEditor`** (`src/components/layout/drawer/PyBotCodeEditor.tsx`). The only action button is one that sends the updated script to the selected probe. The new script becomes that probe's operating instructions, via the existing `UPDATE_PROBE_SCRIPT` action. No Check Syntax / Apply Patch / Copy Memory Dump buttons. |
| Ledger / Cargo / Financials / Loans          | The top **Hold** tab is renamed **Ledger**. Its current content becomes a **Cargo** sub-tab. **Financials** and **Loans** move under the **Ledger** tab.                                                                                                                                                                                               |
| Comms sub-tabs                               | **StarBot · Probes · Log.** `Probes` is a new sub-tab.                                                                                                                                                                                                                                                                                                 |
| Desktop (1280px+)                            | The bottom drawer becomes a **right-side console beside the star map**, as in the mockup. The probe workbench (fleet list left, detail right) lives in that console.                                                                                                                                                                                   |
| Map                                          | **Trails and labels only.** Dashed trails, range/ETA labels, status pills, and fog-of-war gating. No `Map Mode` toggle and no `Show probe trails` checkbox.                                                                                                                                                                                            |
| PyBot                                        | **Always on, not feature-flagged.** It is the Python script-based autopilot.                                                                                                                                                                                                                                                                           |
| Probe history storage                        | **Separate IndexedDB database** like `logStorage`. One global circular buffer capped at **50,000 entries**. The oldest entries are dropped when it is full.                                                                                                                                                                                            |
| Hold → Ledger                                | **Labels only.** Keep the internal id `'hold'`.                                                                                                                                                                                                                                                                                                        |
| Delivery                                     | **Three UI PRs, plus one engine precursor PR.**                                                                                                                                                                                                                                                                                                        |

## 2. Open decisions (resolve before the PR named)

1. **PyBot sub-tab** (blocks PR-2). PyBot is the Python script-based autopilot and must be always on.
   Its flag is already `'verified'` (`PYBOT_FEATURE_FLAG` in `src/lib/featureFlags.ts`), and gates
   G2 and G3 are approved in `docs/pybot/GATES.md`. The flag scaffolding is still in place (see §3).
   **Resolved by owner:** PyBot keeps its own Comms sub-tab: `StarBot · Probes · PyBot · Log`.
   **Resolved by owner:** remove the flag scaffolding in a cleanup PR before PR-1 (see PR-0.5 below).
2. **Hold → Ledger rename scope (resolved by owner):** labels only. Keep the internal id `'hold'`
   in `ShellTabId`, `SHELL_TABS`, `PANEL_TO_TAB` and their tests. The drawer tab is not persisted
   (`App.tsx` uses `useState('cargo')`), so no save migration is needed.
   Label sites to change: `src/components/layout/drawer/tabMeta.ts:59`, `src/lib/drawerHelpContent.ts:6`,
   the `cargo` label in `src/lib/featureFlags.ts:67`, the "Cargo Hold" heading in `CargoTab.tsx`,
   the `DRAWER_TABS` aria labels in `tests/e2e/helpers/drawer.ts`, and the e2e specs
   `accessibility-app`, `drawer-height-toggle`, `uat-core-loops` and `layout-audit`.
   StarBot copy that says "the hold" (`src/starbot/travelAdvice.ts`, `adviceCopy.ts`,
   `reference/referenceSurface.ts`) is a separate copy decision. The StarBot phrases (`cargo`,
   `inventory`) do not change.
3. **Desktop console gripper (resolved by owner):** both. A width splitter on the console's left
   edge, and a height splitter on its top edge. Both are clamped to min/max bounds.
4. **PR-0 storage (resolved by owner).** Use a separate IndexedDB database modelled on
   `src/lib/logStorage.ts`, isolated from saves. Bounded circular buffer with a very high cap.
   Oldest entries are dropped when the cap is reached.

## 3. Current state (verified in the repo)

| Area           | Existing code                                                                                                                                                                                  | Gap                                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Probe state    | `ActiveProbe` in `src/engine/probe.types.ts`; `RetiredProbeNotice`; `logs` capped at `PROBE_LOG_MAX_ENTRIES` in `src/engine/probeEngine.ts`                                                    | No retired-probe history. No full per-probe log.                                            |
| Probe actions  | `PROBE_BUY`, `PROBE_STEP`, `PROBE_CLEAR_FAULT`, `UPDATE_PROBE_SCRIPT`, `DISMISS_PROBE_NOTICE` (`src/engine/gameStateMachine.types.ts`)                                                         | No `RECALL` / `RETIRE` (by decision, not built).                                            |
| Launch UI      | `src/components/probes/ProbeLaunchPanel.tsx` (tier pills, 8-way `PROBE_DIRECTION_OPTIONS`); mounted in `SpaceportWelcomeScreen.tsx` and `src/app/phaseSheets.tsx`                              | Not part of the Comms workbench yet.                                                        |
| Map            | `src/components/map/ProbeMarkerLayer.tsx` draws tier-shaped markers. `buildProbeMarkers` and `rangeLeftLY` are in `src/lib/probeView.ts`.                                                      | No trails, no ETA/range labels, no status pills.                                            |
| Retired notice | `formatProbeNotice` in `src/lib/probeView.ts`; log milestone in `src/components/layout/drawer/logDiffMessages.ts`                                                                              | No help-slot banner. `DISMISS_PROBE_NOTICE` exists and can be dispatched by the banner's X. |
| Comms / Log    | `src/lib/shellTabs.ts` (`SHELL_SUBTABS`, `PANEL_TO_TAB`); `LogTab.tsx`; `logTypes.ts` already has a `'probe'` kind                                                                             | No `Probes` sub-tab. No `Probe` filter. Log order must be checked.                          |
| Hold / Cargo   | `tabMeta.ts` (`hold: 'Hold'`), `featureFlags.ts` (`cargo` label `Hold`), `CargoTab.tsx` ("Cargo Hold" heading)                                                                                 | Rename and sub-tab move.                                                                    |
| Persistence    | `src/lib/persistence.ts` (`space_idle_db`, store `gameState`), `src/lib/saveMigrationChain.ts`, `src/engine/probeMigrations.ts`, `src/lib/logStorage.ts` (IndexedDB ring buffer + sync mirror) | PR-0 adds the history store and migration.                                                  |
| PyBot editor   | `PyBotCodeEditor.tsx` (CodeMirror, lint via `checkPyBotScript`)                                                                                                                                | Imports `@/pybot/check/*` types and `@/lib/pybotRuntime`. See §6.                           |

## 4. Sequence

```mermaid
flowchart LR
  PR05["PR-0.5 Remove PyBot<br/>flag scaffolding"] --> PR1["PR-1 Ledger/Comms tabs,<br/>Log Probe filter + order,<br/>retirement banner"]
  PR0["PR-0 Engine + IndexedDB<br/>full probe activity history"] --> PR1
  PR1 --> PR2["PR-2 Comms → Probes workbench<br/>mobile stack + desktop console"]
  PR2 --> PR3["PR-3 Map trails, ETA/range labels,<br/>status pills"]
  PR0 -. "Lost/Retired filter,<br/>full detail log" .-> PR2
```

### PR-0.5 — Remove the PyBot feature-flag scaffolding (cleanup, no behaviour change)

**Goal:** PyBot is always on. Remove the flag, not the feature.

**Scope:** `PYBOT_FEATURE_FLAG` and `isPyBotEnabled` in `src/lib/featureFlags.ts`, the `pybot`
drawer-tab and `map.pybot-pill` registry entries, the `pybotOnly` option in `src/lib/shellTabs.ts`,
and the call sites in `usePersistentGame.ts`, `renderMapStage.tsx` and `renderShell.tsx`. Update
the flag-off proof test, replaced by `PyBotAlwaysOn.test.tsx`. The PyBot drawer callbacks moved
into `src/app/pybotTabProps.ts` so they are unit-tested.

**Check first:** `src/lib/featureFlags.ts` is not on the protected-guardrail list, but confirm the
change touches no line that mentions `pybot` in a shared-line file (`package.json`,
`vite.config.ts`, `stryker.config.mjs`, `scripts/mutation-targets.mjs`, `src/engine/commands.ts`).
Those lines are PyBot-only.

**Gates:** UI-visible removal of the flag, so run the UI gates in PR-1's list.

### PR-0 — Engine + IndexedDB probe activity history (precursor, no UI)

**Goal:** keep a complete, ordered activity log for every probe, including retired ones, so the UI can
read it later. Design it generically so future NPCs (not just probes) can use it.

**Scope:**

- Engine (`src/engine/`): add a retired-probe record (id, tier, direction, final counters, reason,
  last system) and an append-only activity entry type. Keep `ActiveProbe.logs` as the recent window
  for the PyBot VM, so existing behaviour and formulas do not change.
- Engine tests: retirement appends a record; activity order is stable; the capped window still
  matches today's output; seeded determinism is unchanged. Add a fuzz case.
- Persistence (`src/lib/`): store the archive per §2.4. Follow `src/lib/logStorage.ts` for the sync
  mirror, so UI reads never `await` IndexedDB.
- Save migration: add a step to `src/lib/saveMigrationChain.ts`, with the helper in
  `src/engine/probeMigrations.ts`. Old saves must load and gain empty history.
- Do not modify turn order, RNG, fog-of-war, or the `PROBE_STEP` / VM rules.

**Gates:** `npm run check:fast`, the engine and persistence tests touched, then `npm run verify`
once. No UI, so no Playwright or Storybook. The change is engine code, so it needs ≥ 85% diff
coverage. Draft PR.

**Done when:** a probe that retires leaves a readable record with its full activity, and an old save
migrates without loss.

### PR-1 — Ledger/Comms navigation, Log Probe filter, retirement banner

1. **Hold → Ledger.** Change the label in `tabMeta.ts`, `featureFlags.ts` and `drawerHelpContent.ts`
   (keep the id, per §2.2). Rename the `CargoTab` heading to "Cargo".
2. **Ledger sub-tabs.** `SHELL_SUBTABS.ledger` (or `hold`, per §2.2) = `Cargo · Financials · Loans`.
   Move `financials` and `loans` into that tab in `SHELL_SUBTABS` and `PANEL_TO_TAB`. Update
   `src/lib/shellTabs.test.ts` (it enforces that the two tables agree).
3. **Comms sub-tabs.** `StarBot · Log`. The `Probes` sub-tab is added in PR-2, so no empty tab ships.
   Keep PyBot as decided in §2.1 (the flag-gated item stays as it is until that is decided).
4. **Log tab.**
   - Sort entries newest first without mutating the source array (`[...entries].reverse()` or a
     sort on a copy). Add a test that the input array is not changed.
   - Add a `Probe` filter option that shows `kind === 'probe'` entries. Until PR-0 lands, this shows
     the existing milestone entries only.
5. **Retirement banner.** A `HelpBar` (`src/components/elements/HelpBar.tsx`) slot above the dock shows
   `formatProbeNotice(latestRetiredProbeNotice)` with a 44×44 px `X`. The `X` dispatches
   `DISMISS_PROBE_NOTICE`. Normal help text returns when the notice is cleared.

**Gates:** UI PR. Run `npm run check:fast`, Vitest for `shellTabs`, `LogTab`, `HelpBar`, then
`npm run verify` once. Then `npm run test:e2e`, `npm run build-storybook`,
`npm run test:e2e:storybook` once, and capture screenshots at **390×844** and **1280×800** (CLAUDE.md
rule). Stories are required for the banner and the Log filter.

### PR-2 — Comms → Probes workbench

**Mobile (390×844):** fleet list is the root. Selecting a row stack-swaps to the detail, with a
`← Probes` back link. Use `env(safe-area-inset-*)`, 44×44 px hit targets, and `overscroll-contain`.

**Desktop (1280px+):** the drawer becomes a right-side console beside the map. Fleet list left,
detail right.

**Fleet list**

- Filter chips: `All · Active · Traveling · At port · Faulted`. Default to `Active`. The
  `Lost / Retired` chip waits for PR-0.
- Compact row: tier (Recon / Survey), id/bearing, status pill, remaining range (LY), findings count,
  fault indicator.
- Status comes from `ActiveProbe.status` and `fault`. Use `StatusBadge` for pills.

**Detail**

- Header: state, origin → target/last node, remaining range (`rangeLeftLY`), ETA (`legRemainingSeconds`),
  and one quick action, `Center on Map`. **No Recall, no Retire** (§1).
- Launch / vector controls: reuse `ProbeLaunchPanel` and `PROBE_DIRECTION_OPTIONS`. Show the
  fallback warning when `ProbeBearingResolution.fallbackTriggered` is set.
- Editor: reuse `PyBotCodeEditor`. One action, which dispatches `UPDATE_PROBE_SCRIPT` for the
  selected `probeId`. Check the payload shape in `gameStateMachine.types.ts` before wiring it.
- Discoveries: cataloged bodies (deduplicated), `Safe` / `Unsafe` badges (`body.safety`),
  `resourceHints`, discovered Periodic Table elements. Read the probe counters that already exist;
  full per-probe discovery detail waits for PR-0.
- Probe log: the probe's own entries, newest first. Until PR-0, this is the capped window in
  `ActiveProbe.logs`.

**State rules**

- The selected probe stays open if it retires while the filter is `Active`. Show `RETIRED` and the
  reason from `latestRetiredProbeNotice`.
- Per-`probeId` draft edits survive row switches. Keep drafts in a hook (`useProbeDrafts`), in memory
  only, keyed by `probeId`.

**Component rules:** each component ≤ 60 lines. Use `src/components/elements/*` only. Stories for
the list, row, detail header, filter chips and console layout. Mobile and desktop layouts are
asserted by geometry and ARIA, not pixel snapshots.

**Gates:** UI PR, same as PR-1, plus the probe Storybook stories. Screenshots at 390×844 and 1280×800.
Also capture the spec's desktop size, 1440×900. CLAUDE.md says 1280×800 and spec §5 says 1440×900, so
capture both.

### PR-3 — Star map probe rendering

- Extend `ProbeMarkerLayer.tsx`: dashed trails, range/ETA labels, status pills.
- Trails use the probe's recorded hops (`visitedNodeIds`) and the leg in flight. Draw a trail
  segment only if both ends are on the charted map, the same rule `markerPosition` already follows.
  Fog of war must not leak.
- Keep marker hit targets ≥ 44×44 px after counter-scaling. Check legibility at deep zoom.
- No Map Mode toggle and no trails checkbox (§1).

**Gates:** UI PR, same as PR-2. Geometry test for the counter-scaled hit target. Stories for
trails, labels and status pills.

## 5. Per-PR checklist (applies to every PR in this plan)

1. Read `CLAUDE.md` and `docs/implementation-punchlist.md` for the areas you touch.
2. Iterate with `npx tsc --noEmit` and the test files you touched. Do not run `npm run verify` while
   iterating.
3. Only `src/engine/`, `src/lib/`, and `src/components/` are touched by these PRs. Do not touch
   `src/pybot/`, `src/pybot-ide/`, `docs/pybot/`, `scripts/pybot/`, `tests/pybot/`, or the PyBot-IDE
   Vite and Playwright configs. Those belong to a `pybot/` branch.
4. Do not edit guardrail files (`eslint.config.*`, `scripts/guards/**`, `.github/workflows/**`, and
   the others in `CLAUDE.md`). If a rule blocks you, stop and report.
5. Use `lookup()` from `src/lib/records.ts` for record reads and `noop` from `src/lib/noop.ts` for
   empty callbacks.
6. Run `npm run verify` once, then `npm run check:fast` before every push.
7. Open a Draft PR and follow the `pr-audit-handoff` skill. Arm auto-merge only after `origin/main`
   has been merged in and the checks have passed on that head.
8. Do not regenerate `docs/CODEBASE_SNAPSHOT.md` unless exported types in `src/engine/`,
   `src/types/`, or `src/lib/featureFlags.ts` changed. PR-0 and PR-1 will change them.

## 6. Risks and gaps

- **PyBot boundary.** `PyBotCodeEditor.tsx` already imports `@/pybot/check/*` types and
  `@/lib/pybotRuntime`. Confirm the ESLint boundary allows these imports for components. If it does
  not, PR-2 must not add new PyBot imports, and the editor reuse needs a `pybot/` branch.
- **Log Probe filter before PR-0.** It shows milestone entries only, not every probe event. Label
  it accordingly, or hold the filter until PR-0.
- **Saves.** PR-0 changes saved shape. Test a save from `main` with the migration chain, and check
  that a reload keeps probe history.
- **Desktop console** changes the shell layout for every tab. Test StarBot, Log and Ledger on
  1280px+ as well as the probe workbench.
- **Viewport.** iOS hit targets need the device check that the existing iPhone notes describe
  (`docs/implementation-punchlist.md`, P-01). Geometry tests cannot replace that check.
- **Hidden scope.** Recall and Retire are out of scope. Nothing in the UI may suggest that they
  exist.
