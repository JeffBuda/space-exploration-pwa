# Implementation Punchlist

**Status:** the single remaining-work document for `docs/` (consolidated
2026-12-15 from the UX reviews/handoff, the StarBot second-phase plan, the
testing plan, the React architecture review, the iOS keyboard synopsis, and
the minigame standardization tickets — all since deleted; see Appendix B for
where their content lives now). Completed work is **not** re-listed here:
if a behaviour already has code and tests, it is done.

**How to use:** work top-down. Each `P-xx` block is a self-contained prompt
for one implementing agent = one PR. Copy the block, fill nothing in, and
follow it literally; stop and report instead of improvising where a prompt
says to stop.

## Standing rules for every prompt below

- Read `CLAUDE.md` first and follow it fully (engine-first architecture,
  elemental UI components only, ESLint budgets, no `any`, `lookup()`/
  `noop` helpers, draft PR + `pr-audit-handoff` + auto-merge arming).
- Iterate with `npx tsc --noEmit` and only the touched test files. Run
  `npm run check:fast` before pushing and `npm run verify` **once** when
  ready; fix all FAILs as one batch. See CLAUDE.md § Verification Budget.
- Never edit protected guardrail files (`eslint.config.*`,
  `scripts/guards/**`, `.github/workflows/**`, `knip.*`,
  `.dependency-cruiser.*`) on a feature branch — if a guard blocks you,
  fix the underlying code or stop and report. Prompts that genuinely need
  a workflow/config change say so and name the approved branch prefix.
- New UI primitives go in `src/components/elements/` with a Storybook
  story before use; game logic goes in `src/engine/` or the owning
  `src/minigames/<game>/` slice — components only render and dispatch.
- If a prompt's premise turns out false against current `main`, stop,
  re-verify with grep, and report the discrepancy rather than building
  on it.

## Priority index

| #    | Prompt                                                               | Why now                                                               |
| ---- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| P-00 | Close the stale-branch merge hole that reddened `main`               | Root cause found 2026-12-15; one ruleset flip + one workflow sentence |
| P-01 | Verify the #293 viewport cure on a physical iPhone                   | Cheapest open risk; closes BT-17/UX-01 tails                          |
| P-02 | StarBot PR13: finance-aware advisor (sell cargo)                     | Unblocks the chat-only-win goal; tests already red-by-design          |
| P-03 | Minigame shell copy: verb, result headline, ack label, mining labels | User-visible defects reintroduced by the shell refactor               |
| P-04 | React P0-2: effect-budget guard                                      | Prerequisite that protects every later refactor                       |
| P-05 | React P2-6: shell-level error boundary                               | A screen crash can still white-screen the shell                       |
| P-06 | BT-16: deploy the tested artifact, don't rebuild                     | Deployed ≠ tested is a correctness hole                               |
| P-07 | Storybook geometry tier completion (BT-4/6/10)                       | The tier exists but asserts almost nothing                            |
| P-08 | BT-5: replace residual synthetic clicks                              | Hit-testing claims need real clicks                                   |
| P-09 | BT-8 + BT-9: spacing contracts + adversarial fixtures                | One coherent geometry PR                                              |
| P-10 | CI P3: dedupe the three Vitest runs                                  | ~2 min saved on every PR                                              |
| P-11 | StarBot PR7/PR8 tails: phase-filtered suggestions, help aliases      | Small parser/planner completions                                      |
| P-12 | React P0-3 + P3-1: a11y-strict completion, raw-timer lint            | Mechanical, mostly lint churn                                         |
| P-13 | React P1-3/P1-4: ref-mirror deletion, runner dedupe                  | Cheap hook hygiene                                                    |
| P-14 | UX remainders bundle (WI-18 trophy, WI-13 zoom, UX-02/03/08/10)      | Small, well-specified leftovers                                       |
| P-15 | BT-1 Visual UX Contract + BT-14 Storybook artifacts + BT-13 template | Documentation/evidence hygiene                                        |
| P-16 | StarBot PR6 tail: store probe findings for detail answers            | Needs a small engine design decision                                  |
| P-17 | State-command audit §5 tails: dismissals, `TAP_ROUTE_NODE`           | Investigate-then-implement                                            |
| P-18 | Minigame T7 tail: last balance constants into ParamSpec              | Optional literal completeness                                         |
| P-19 | React stores: `gameStore`, `tickClock` (P1-1/P1-2)                   | Biggest structural win; do after P-04                                 |
| P-20 | React hook hygiene II: painters, clock, prepared-file, unmount       | Well-specified, medium size                                           |
| P-21 | React Compiler transform pilot (P2-5) + React 19 idioms (P3-3)       | Spike with a go/no-go decision                                        |
| P-22 | Desktop: `DataTable` elemental, then Command Deck v2 (WI-15/16)      | The d1–d3 mockups are the spec; keep them until built                 |
| P-23 | Desktop: market/job-board tables (WI-16)                             | Depends on P-22's `DataTable`                                         |
| P-24 | Desktop: keyboard shortcuts + pointer (WI-17) and extras (WI-20)     | Depends on P-22 layout                                                |
| P-25 | New mechanics (WI-19/A13): autopilot queue first                     | Product-decision gated; stop-and-ask built in                         |
| P-26 | CI P5: zero-manual-QA funnel gap audit                               | Verification sweep, report-only if clean                              |

---

### P-00 — Close the stale-branch merge hole that reddened `main` (2026-12-15)

> Prompt: Fix the process hole that let a tree failing `tsc` merge with
> every check green, then write down what happened so it stays fixed.
>
> **What happened (verified against GitHub, 2026-12-15):** PRs #289,
> #291, #292, and #293 were all branched from the same base `e8c3851`
> (#289's tab overhaul + Help pill, #291's `map`→`nav` tab rename, #292's
> expanded-tab help, #293's viewport fix). Each PR's checks ran against
> its own stale tree and passed — #291's tree had no `TAB_HELP_CONTENT`
> keyed by `map` to break, #292's tree still had `ShellTabId` containing
> `'map'`. #292 merged 11:49Z, #291 merged 11:51Z: #291 renamed
> `ShellTabId` to `'nav'` but never touched the `TAB_HELP_CONTENT` key
> (it didn't exist on its base), so the combined `main` kept
> `map: TAB_MAP_HELP` under a `Record<ShellTabId, …>` with no `'map'`.
> Post-merge CI on `main` (`45c5119`) then failed Typecheck, Lint,
> Engine Tests, Production Build, and Diff Coverage — loudly, and to no
> effect: #293 auto-merged two minutes later on its own stale-green
> checks. Local `npm run verify` was green on every branch for the same
> reason: it runs against the branch working tree, and `--base` only
> changes guard/diff-coverage comparison — nothing integrates current
> `main` before merge.
>
> **Root cause:** the `main` branch ruleset (id 29272151) requires 14
> status checks but sets `strict_required_status_checks_policy: false`
> — branches are **not** required to be up to date before merging.
> Auto-merge therefore fires on stale-head results, and the
> never-tested combined tree lands unchecked.
>
> Task, in order:
>
> 1. **Owner settings change (not a PR):** in the `main` ruleset enable
>    "Require status checks to pass" **with** "Require branches to be
>    up to date before merging"
>    (`strict_required_status_checks_policy: true` via
>    `PUT /repos/{owner}/{repo}/rulesets/29272151` by a repo admin, or
>    Settings → Rulesets → main). Consider also enabling the merge
>    queue in the `pull_request` rule — it serializes merges and tests
>    each combined tree; adopt it only if the extra latency is
>    acceptable, otherwise strict-required alone closes this hole.
>    Verify afterwards with
>    `gh api repos/JeffBuda/space-exploration-pwa/rulesets/29272151 --jq '.rules[] | select(.type=="required_status_checks") | .parameters.strict_required_status_checks_policy'`
>    → `true`.
> 2. **Encode the agent-side habit in `CLAUDE.md`** (PR Workflow
>    Instructions): before arming auto-merge, if `origin/main` moved
>    since the branch forked, update the branch (`git merge
origin/main` or rebase, per branch-owner practice), re-run
>    `npm run check:fast` + relevant tests, and only then arm. State
>    explicitly that `npm run verify` on a stale branch proves nothing
>    about the combined tree. Mirror the sentence into the
>    `pr-audit-handoff` skill (`.claude/` + `.agents/` copies).
> 3. **Make red `main` loud (optional but recommended):** a scheduled
>    workflow (protected-config branch prefix required — `.github/
workflows/**`) that runs on `main` push/schedule and opens or
>    updates one tracking issue when required checks fail, closing it
>    when green again. If the prefix route is not available, stop after
>    steps 1–2 and say so.
>
> Acceptance: ruleset query returns `true`; CLAUDE.md + skill carry the
> update-before-arm rule; the next two parallel PRs touching the same
> files merge only after an "Update branch" re-run. Record completion
> by annotating this prompt, not by deleting it.

### P-01 — Verify the #293 viewport cure on a physical iPhone

> Prompt: Verify the installed-PWA viewport fix from #293 on a real iPhone
> and record the trace. Context: standalone shell height is now `100lvh`
> (`src/index.css:190-196`) and `useViewportGapRecovery` heals a stuck
> viewport by comparing live `visualViewport.height` against the `100lvh`
> probe (`src/lib/viewportGapRecovery.ts`, `src/hooks/useViewportGapRecovery.ts`).
> The diagnosis (Appendix A) is settled; the _cure_ has never been
> device-verified. Using the in-app diagnostics (`useViewportDiagnostics`,
> `src/lib/viewportTrace.ts`), capture one trace per scenario and paste the
> results into Appendix A of this file: (1) cold launch in standalone,
> (2) open/close the keyboard on the Co-Pilot chat 3×, (3) rotate to
> landscape and back, (4) open a `ModalSheet` after a keyboard cycle
> (fixed-position content is the known limit). Acceptance: each scenario
> either shows the shell at full height or a `healed`/`still stuck` log
> line with the measured values; if a scenario stays stuck, stop and file
> the trace — do not change recovery code in this PR. No code changes
> expected; docs-only PR updating Appendix A. Other iOS versions/devices
> are out of scope unless already in hand.

### P-02 — StarBot PR13: finance-aware advisor (sell cargo to win by chat)

> Prompt: Make the ten-seed chat-only win pass. Today
> `src/lib/copilotChatOnlyWin.playthrough.test.ts:283,302` are
> `it.fails(...)` because every seed ends in `BANKRUPTCY`: the advisor in
> `src/starbot/advisor.ts` + `src/playkit/autopilot/` pursues discovery
> and never sells cargo (test header, `:17-22`). Teach the solver/advisor
> a finance leg — when credits are the binding constraint on the next
> objective, travel to a port, sell the held cargo (respecting contracts'
> `neededForContract` reservations in `src/lib/marketRows.ts`), and
> continue — using only engine actions dispatched through the existing
> chat/session path, never UI. Keep the advisor deterministic and
> seed-reproducible; fog-of-war rules unchanged. Acceptance:
> `copilotChatOnlyWin.playthrough.test.ts` victory tests pass with `.fails` removed
> (all ten seeds reach `CODEX_VICTORY`), transcript retained, and the
> autopilot/endgame simulation tests still pass
> (`RUN_PLAYTHROUGHS=1 npx vitest run src/lib/copilotChatOnlyWin.playthrough.test.ts src/engine/endgameSimulation.playthrough.test.ts`).
> If a seed still bankrupts for a non-finance reason, stop and report the
> seed's failure classification instead of special-casing it.

### P-03 — Minigame shell copy: verb, result headline, ack label, mining labels

> Prompt: Fix four verbatim-copy defects the minigame-shell refactor
> reintroduced. (1) `MinigameResults.tsx:30` renders `You won`/`You lost`
> for every game — replace the generic headline with the game's own
> outcome summary (the shell already receives per-game summary lines;
> e.g. Jammer stakes) and keep win/lose styling. (2) The results dock
> button says `OK` — label it with the next action the engine is waiting
> for (continue/claim/etc., from `pendingResult` semantics in
> `src/engine/minigames/minigame.types.ts`), falling back to a plain
> `Continue` where no next action exists. (3) The instructions dock
> always says `Play` (`MinigameStageShell.tsx`) while Scanr copy says
> "Tap Scan, or press Space or Enter" — the primary button must use the
> game's own verb from its instructions descriptor
> (`src/minigames/host/vendorTypes`/`minigame.types.ts` instructions),
> so Scanr reads `Scan`. (4) Mining screen still renders unexplained
> `{n} units held` and `0 EN/m (Mining)` via `StatusBar`/`MiningScreen` —
> give both plain labels ("in cargo", "Energy/min while mining") without
> changing the numbers. Update the pinning tests
> (`registry.standard.test.tsx`, `MinigameStageShell.test.tsx`,
> `MiningScreen.test.tsx`, `StatusBar.test.tsx`) to the new strings;
> engine/sim untouched. Acceptance: the four strings above are gone from
> user-facing output (grep), minigame contract suite green, one
> Storybook story per changed element updated.

> **Done (2026-12-15):** `MinigameResults` headlines the game's first summary line
> (humanized outcome when a game summarized nothing) with win/lose styling kept; the
> results dock reads `Claim and continue` for a live win and `Continue` otherwise
> (losses and practice runs); the instructions descriptor gained `startLabel`, set by
> every game (Scanr: `Scan`), falling back to `Play`; mining badges read `{n} in
cargo` and `0 Energy/min while mining` (the `StatusBar` default matches). Pinning
> unit tests and the e2e specs/helpers updated; engine/sim untouched.

### P-04 — React P0-2: effect-budget guard

> Prompt: Add the ratchet that stops `useEffect` growth. Baseline at
> audit: 38 `useEffect(` call sites in 26 production files (tests/stories
> excluded) — the original review counted 26 and predicted exactly this
> drift. Create `scripts/guards/effectBudget.mjs` following the existing
> guard patterns in `scripts/guards/` (see `ratchet.mjs` and
> `ratchet-baseline.json`): count call sites per production file under
> `src/`, store the per-file baseline, fail when any file exceeds its
> baseline (decreases always allowed; new files baseline at their first
> count but flagged in the guard output). Wire it into
> `scripts/guards/run.mjs` and unit-test it (`effectBudget.test.mjs`)
> with in-memory fixtures — do not touch protected-config rules; the
> guards directory is the sanctioned home for a new guard on this
> branch only if the guard passes without weakening any existing check.
> Acceptance: `npm run guards` passes and fails on a deliberately seeded
> extra effect in a scratch copy; no production source changes.

**Done (2026-12-15):** `scripts/guards/effectBudget.mjs` +
`effect-baseline.json` (38 call sites in 26 production files, matching the
audit) wired into `scripts/guards/run.mjs`; decreases pass, rises and
unbaselined new files fail, and `--update-effect-budget` rewrites the
baseline while flagging new/raised entries. Landed on the approved-prefix
branch `guards/p04-effect-budget` (the `scripts/guards/**` protected-config
rule requires it) with no production source changes.

### P-05 — React P2-6: shell-level error boundary

> Prompt: Contain render crashes at the shell. `FaultBoundary`
> (`src/components/ui/FaultBoundary.tsx`) already wraps minigame/drawer
> panels, but `App.tsx` has no boundary around screen content, so a
> screen render throw white-screens the whole installed app. Wrap the
> screen content (not the boundary itself) in `App.tsx` with the
> `FaultBoundary` pattern, but with a shell-grade fallback: plain copy
> that the run is saved (it is — persistence is engine-side) and a
> Reload action; reset on phase change so navigating away retries. Do
> not change `FaultBoundary`'s existing panel behaviour. Acceptance: a
> test renders a throwing screen through `App`/shell and asserts the
> fallback + Reload, and that the HUD/chat shell remains interactive;
> existing `FaultBoundary` tests untouched and green.

### P-06 — BT-16: deploy the tested artifact

> Prompt: Make the deployed PWA byte-identical to the CI-tested one.
> Today `Production Build` uploads `app-dist` and Browser UAT consumes
> it, but `.github/workflows/deploy-pages.yml:36-45` (and
> `manual-deploy-pages.yml`) rebuild from source. Change the deploy
> workflows to download the tested `app-dist` artifact from the merge
> commit's CI`run and publish it (plus the Storybook build output as
today), removing the rebuild step; keep the merge-gate trust comment
accurate. **Branch-prefix warning:**`.github/workflows/**` is
protected-config territory — this PR must target an approved-prefix
branch per CLAUDE.md (`lint/`, `guards/`, `slop-guard/`) or stop and
report. Acceptance: deploy workflow downloads `app-dist`by`<merge-sha>`, rebuild step gone, manual-dispatch path still works by
> dispatching from the target commit; no app code changes.

### P-07 — Storybook geometry tier completion (BT-4/6/10)

> Prompt: Finish the Storybook geometry tier. The app-side audit exists
> (`tests/e2e/helpers/layoutAudit.ts`: clipped/obscured/outside-viewport
> detection) but no Storybook spec calls it, and the Storybook project
> runs only 390×844. (1) Call `auditLayout`/`expectCleanLayout` from
> `tests/e2e/storybook/elemental-ui.spec.ts` over the elemental stories
> it already renders. (2) Add a short-height project (320×568, matching
> the app matrix in `mobile-viewport.spec.ts`) to
> `playwright.storybook.config.ts`. (3) Add a covered/uncovered story
> manifest comment in the spec header listing which elemental stories
> have geometry assertions — update it as coverage lands, don't fake it.
> Acceptance: Storybook e2e (`npm run test:e2e:storybook`) passes at
> both viewports; a deliberately overflowing story fixture fails the
> audit (verify locally, then remove the fixture).

### P-08 — BT-5: replace residual synthetic clicks

> Prompt: Replace synthetic click dispatch with real locator clicks where
> the test's claim is hit-testing/interaction. Known sites:
> `elemental-ui.spec.ts` (~121,130), `chaos.spec.ts:33`,
> `job-board.spec.ts` (~38,265), `probes.spec.ts:16`,
> `uat-core-loops.spec.ts` (~60,105), and the `scanMinigame.ts` helper —
> re-grep `dispatchEvent`/`element.click()` in `tests/e2e/` first; the
> list will have drifted. Where a synthetic dispatch is genuinely
> required (documented in-file, e.g. iframe/canvas limits), leave it and
> keep its justification comment. Acceptance: zero unjustified synthetic
> clicks remain; `npm run test:e2e` green on touched specs.

**Done (2026-12-15):** all 8 residual sites replaced with real locator
clicks (`elemental-ui.spec.ts`, `probes.spec.ts`, `chaos.spec.ts`,
`job-board.spec.ts`, `uat-core-loops.spec.ts`, `helpers/scanMinigame.ts`),
including the rapid cadence loops and the SVG map-node click — all touched
specs green on Chromium + WebKit. Left as documented non-click dispatches:
`visibilitychange` and slider `input` events, which have no real-gesture
equivalent. Recurrence is blocked by the new `no-synthetic-clicks` custom
ESLint rule (`eslint-rules/no-synthetic-clicks.cjs`, scoped to
`tests/e2e/**`, tests in `scripts/guards/no-synthetic-clicks.test.mjs`),
which bans `dispatchEvent('click')`/`MouseEvent('click')` dispatch and DOM
`.click()` inside `evaluate` callbacks; justified exceptions need a
reasoned `eslint-disable-next-line`. Landed on the approved-prefix branch
`slop-guard/p08-no-synthetic-clicks` (the protected-config rule requires
it for `eslint.config.js`/`eslint-rules/**`).

### P-09 — BT-8 + BT-9: spacing contracts + adversarial fixtures

> Prompt: Add systematic spacing/content contracts. (1) Introduce the
> `data-ux-layout-group` convention on the main layout groups (HUD bar,
> bottom dock, drawer tab bar, modal sheets) in the shared components,
> then assert non-overlap/monotonic spacing between sibling groups with
> bounding boxes in the mobile-viewport geometry spec, ≥ at 320×568 and
> 393×852. (2) Build a small reusable adversarial fixture set — long
> labels, 9-digit credits, empty/full cargo text, longest element/system
> names (reuse `MenuRow.stories.tsx:69` and `DebugTab.stories.tsx:76`
> cases) — as Storybook variants, and run the layout audit (P-07) over
> them. No visual/layout redesign: fixtures that overflow get a contract
> fix in the owning component or a documented `data-ux-truncated`
> exception. Acceptance: new specs green; every fixture either passes
> clean or carries an explicit intentional-truncation marker.

### P-10 — CI P3: dedupe the three Vitest runs

> Prompt: Stop running the full suite three times per PR. CI currently
> runs `--project=node`, `--project=jsdom`, and then `test:coverage`
> over everything (`ci.yml` Engine/UI/Diff-Coverage jobs). Produce one
> coverage result that feeds `scripts/diff-coverage.mjs`: either a
> single `test:coverage` run whose per-project lcov is split for the
> jobs that need it, or merged lcov from the two project runs — pick
> whichever the existing `vite.config.ts` coverage config supports
> without new tooling. **Branch-prefix warning:** `.github/workflows/**`
> is protected — use an approved-prefix branch or stop and report.
> Acceptance: Diff Coverage check still fails below 85% on a seeded
> uncovered line (verify locally via `npm run diff-coverage`), Engine &
> UI jobs no longer each run the whole suite, and the PR description
> quotes the CI wall-clock before/after from the run itself.

### P-11 — StarBot PR7/PR8 tails

> Prompt: Complete the two partial StarBot plan items. (1) PR7:
> `copilotSuggestions` (`src/lib/copilotSuggestions.ts:86-96`) returns a
> static list regardless of phase — implement phase/context filtering
> with the planned `getSuggestedActions(state, context)` semantics on
> top of the existing planner validation (`copilotInfoPlanner.ts`,
> `copilotExits.ts`): suggestions must be valid in the current phase
> (fog-filtered like `visibleObjective`), never merely tap-validated
> later. (2) PR8: add the missing help aliases — "What can I say?",
> "Show examples", "How do I use StarBot?" — routed to the existing ≤8-line
> phase overview (`copilotHelp.ts:294-304`), with entries in
> `COMMANDS.md` via the generator (never hand-edit
> `docs/starbot/COMMANDS.md`; run
> `UPDATE_STARBOT_COMMANDS=1 npx vitest run src/test/starbot/commandReference.test.ts`
> and read the diff). Follow the `new-starbot-command` skill exactly.
> Acceptance: new phrases covered in `copilotSuggestions`/help tests;
> `commandReference.test.ts` green without the update flag afterwards.

### P-12 — React P0-3 + P3-1: a11y-strict completion, raw-timer lint

> Prompt: Finish the two partial lint items. (1) P0-3: `jsx-a11y`
> strict is currently scoped to drawer/StarBot files
> (`eslint.config.js` ~793) — extend the strict ruleset to all
> production `src/**` and enable `react/no-array-index-key`,
> `react/button-has-type`, `react/no-danger`,
> `react/jsx-no-target-blank` repo-wide; fix every resulting violation
> in code (no new suppressions — the ratchet only goes down). (2) P3-1:
> add `eslint-rules/no-raw-timers-or-listeners.cjs` banning raw
> `setTimeout`/`setInterval`/`addEventListener` in components (hooks in
> `src/hooks/` are the sanctioned home; playkit/starbot already ban
> timers), wired like the existing custom rules, with tests in the
> neighbouring `eslint-rules/*.test.*` style; migrate any component
> violations to hooks/`useTimedFlag`-style helpers you introduce.
> Acceptance: `npm run lint` green with zero new disable comments;
> `LogTab` stays clean.

### P-13 — React P1-3/P1-4: ref-mirror deletion, runner dedupe

> Prompt: Delete the four surviving ref-mirror effects and dedupe the
> minigame runner's key handling. Sites: `useMinigameRunner.ts`
> (`finishRef` mirror), `usePreparedFile.ts:10-12` (`latest`),
> `useGripperDrag.ts:26-28` (`latest` assigned every render),
> `useStarMapViewport.ts:197-198` (`shipFocusRef`). Replace each with
> the effect-free pattern the situation allows (handler-side read,
> callback refs, or render-derived values) following how
> `useKeyboardTracker`/`useViewportGapRecovery` already avoid mirrors —
> no generics-for-generics'-sake. In the runner, remove the
> duplication between the `runKey` option/render-phase `seenKey` adjust
> and the `startedKeyRef` effect (`useMinigameRunner.ts:36,52-66`):
> one mechanism owns "start once per key". Acceptance: grep shows zero
> `latest`/`finishRef` mirrors; runner, gripper, prepared-file and
> star-map viewport tests green; effect count does not rise (P-04).

### P-14 — UX remainders bundle

> Prompt: Land the small leftover UX items as one UI PR (elemental
> components only, engine untouched except where noted). (1) WI-18
> victory polish in `EndGameScreen.tsx`: label the destructive action
> `Start New Run…` with its confirm (already `NewRunConfirm` — surface
> the confirm affordance in the label), keep Endless primary, and add
> Share Codex via the existing `shareOrDownload.ts` helper used by
> minigame export (no new sharing code). (2) WI-13: Codex list
> double-tap-to-zoom / ≥44px cells — if `useCodexViewport` truly does
> not exist (re-grep), implement zoom on `CodexList` with the shared
> viewport hook patterns from `useStarMapViewport`. (3) UX-03: route
> sheet must label first-hop cost distinctly from whole-route total
> (`buildRouteSheetView` in `routeSheetView.ts` — add the fields, label
> both, keep CTA copy). (4) UX-08: discovery reveal gets a
> "Follow next lead" action distinct from Keep mining, jumping to the
> hinted system (`discoveryView.ts` hint) and plotting the course when
> legal. (5) UX-02/10: add the regression assertion that the
> recommended objective and the screen's primary CTA never compete
> (same destination/type) in the relevant screen test. Acceptance:
> touched component tests + `npm run test:e2e` for map/codex/victory
> specs green; screenshots per CLAUDE.md PR rule 5.

### P-15 — BT-1 Visual UX Contract, BT-14 Storybook artifacts, BT-13 template

> Prompt: Documentation/evidence hygiene, no behaviour change. (1) BT-1:
> write the Visual UX Contract into `CLAUDE.md` from the fragments that
> already exist (`CLAUDE.md` no-screenshot rule, `src/index.css:177-180`
> shell contract, `layoutAudit.ts:1-18` diagnosis) plus Appendix A
> below — geometry invariants, hit-testing rules, viewport matrix,
> failure paths; keep it short enough that PRs actually follow it.
> (2) BT-14: upload failure artifacts (trace/screenshot) from
> `storybook-audit.yml` mirroring `ci.yml:565-577` — protected-config
> branch prefix required, or stop and report. (3) BT-13: add the
> bounded adversarial-review rubric as a template under `docs/` (what
> geometry evidence a UI PR must attach per changed screen) — template
> only, no CI automation. Acceptance: `npm run verify` green; contract
> section linked from the geometry specs' headers.

### P-16 — StarBot PR6 tail: probe findings in detail answers

> Prompt: Close the last PR6 partial. Probe detail answers currently
> honestly degrade to counts because findings (discovered element/system
> names) and retired-probe routes are never stored
> (`copilotProbes.test.ts:191-198`). Design the minimal engine-side
> record: store per-probe findings names + the route taken when a probe
> retires, in the engine (never in `src/starbot/` or `src/lib/` — those
> layers only read), with save-migration handling for existing saves
> (absent history = today's honest counts). Then answer probe-detail
> and history questions from the record via the existing planners
> (`copilotProbePlanner.ts:184`, `copilotProbeIntents.ts`). Stop and
> report if the storage proves to need a save-format version bump
> beyond an additive optional field. Acceptance: engine tests for
> recording + migration; `copilotProbes.test.ts` expectations updated
> from "honestly absent" to the stored answers; chat-only harness
> unaffected.

**Done (2026-12-27):** the engine keeps each probe's findings (body and
element ids) and a newest-200 history of probes that lost contact, with route,
findings and log (`ProbeFindings`, `LostProbe` and the optional
`GameState.lostProbes` in `src/engine/probe.types.ts`; an older save has none
and keeps today's counts-only answer). StarBot answers findings, status, route,
catalog, where, log and launch facts for a flying or a lost probe from that
record, by explorer name (`src/lib/copilotProbeFactsPlanner.ts`). Landed with
the space-probe UX redo.

### P-17 — State-command audit §5 tails

> Prompt: Investigate then close the two remaining reachability gaps
> tracked in `docs/starbot/STATE_COMMAND_AUDIT.md` §5 (the doc stays;
> update it as you land each item). (1) Dismissals: enumerate modal/
> transient dismissals not reachable by chat (e.g. update banner,
> generic sheet closes) and add planner intents only where a safe
> idempotent action exists. (2) `TAP_ROUTE_NODE`: determine whether
> tapping a map node has a chat equivalent (set course by name
> exists); if the node-tap carries extra semantics (first-hop
> selection?), implement the equivalent intent or document precisely
> why chat cannot express it in the audit doc. Follow the
> `new-starbot-command` skill for any new phrase (COMMANDS.md via
> generator only). Acceptance: audit §5 updated with verdicts +
> citations; any new intents covered by planner tests run over every
> listed phrase.

### P-18 — Minigame T7 tail: last balance constants into ParamSpec

> Prompt: Finish the configurability sweep's tail. The shell half is
> done (`assistThresholdPercent`); per-game ParamSpecs exist in each
> `src/minigames/<game>/params.ts`, but some balance values remain
> constants (audit found e.g. Haxr `GROUP_SIZE`,
> `SCRAMBLE_INTERVAL_STEPS` in `password-haxr/constants.ts`, Soldiering
> at 2 params). Re-grep every `src/minigames/*/constants.ts` +
> `config.ts`: promote remaining _balance-affecting_ values to
> ParamSpec with the same ranges/defaults discipline as existing specs,
> and record the promoted-vs-exception table **in the repo** (a short
> section in `src/minigames/host/README.md`), one game per commit.
> Render/timing constants that cannot affect outcomes stay, listed as
> exceptions with the reason. Each promotion needs its fixture/golden
> re-record only where defaults change results — defaults must not
> change. Acceptance: `npm run minigames:check` green; host README
> table complete; no balance change in any diff (`simRevision` bumps
> only with a recorded decision).

### P-19 — React stores: `gameStore`, `tickClock` (P1-1/P1-2)

> Prompt: Extract the two stores the architecture review specifies,
> after P-04's effect guard exists to catch regressions. (1) P1-1:
> `usePersistentGame.ts` (326 lines, 6 effects, `hydratedRef` +
> `stateRef` mirrors) → `src/lib/gameStore.ts` owning hydration +
> state-ref duties behind the existing hook API; the hook keeps only
> React binding. (2) P1-2: `useCentralizedTick.ts` re-subscribes its
> interval on `[cadenceMs, dispatch, speedMultiplier]` →
> `src/lib/tickClock.ts` external store with subscribe/getSnapshot,
> so cadence changes don't tear down timers. Behaviour (tick timing,
> save round-trips, offline progression) must be identical: existing
> hook tests pass unmodified or with only import-path changes, and the
> effect count in both files drops measurably (quote before/after).
> Acceptance: `npm run verify` green; no component API changes;
> `usePersistentGame` mirrors gone (grep).

### P-20 — React hook hygiene II (P1-5, P2-1…P2-4)

> Prompt: Land the remaining well-specified hook items in
> dependency order, each as its own commit: (1) P2-1 `clockStore` for
> `useWallClockMs` (bare `setInterval` effect today) via an external
> store like P-19's `tickClock`. (2) P2-3 painters via callback refs:
> `useLanderPainter.ts:23`, `useScopePainter.ts:26`,
> `usePlanetPainter.ts:20` subscribe in effects — convert to the
> callback-ref subscription pattern already used elsewhere, canvas
> output unchanged. (3) P2-2: `usePreparedFile` handler-side prepare —
> remove its 2 effects + `latest` mirror by preparing in the change
> handler. (4) P2-4: extract `useUnmountCleanup` and apply at
> `useTapCombo.ts:18`/`useGripperDrag.ts:29` (after P-13). (5) P1-5
> remainder: viewport/size stores only where a component still
> re-arms effects on resize (`useOrbitViewport.ts:160`,
> `useStarMapViewport.ts:239` `nodeCount`); add the honest-keep comment
> to `useScrollToBottom` if it stays. Acceptance: per-commit tests
> green, painter canvas snapshots/tests unchanged, effect count never
> rises (P-04 guard).

### P-21 — React Compiler transform pilot (P2-5) + React 19 idioms (P3-3)

> Prompt: Spike, decide, then maybe land. Compiler _lint_ rules are
> already errors (P0-1 done); the transform pilot was never tried.
> (1) On a throwaway branch/commit, enable `babel-plugin-react-compiler`
> (or the Vite React equivalent current at implementation time) scoped
> to one subtree (suggested: `src/components/elements/`), run the full
> component suite + Storybook build, and record bundle-size and
> test/pass deltas. (2) Write the go/no-go outcome into this punchlist
> (keep the section, mark the decision): if no-go, remove the spike
> completely and say why in one paragraph. (3) Only on go: roll out
> subtree-by-subtree in follow-up PRs (not this one), and separately
> assess P3-3 (`forwardRef` pervasive; zero `useActionState`/
> `useDeferredValue`): convert only where a measured benefit or a
> compiler requirement exists — no idiom sweep for its own sake.
> Acceptance: decision + evidence recorded here; if landed, single
> subtree green with `npm run verify`, bundle budget intact.

### P-22 — Desktop `DataTable` elemental + Command Deck v2 (WI-15/B2/B6)

> Prompt: Build the desktop foundation the mockups specify
> (`docs/UX/mockups/d1-command-deck.html` + `docs/UX/img/after/d1-command-deck.png`
> are the visual spec; the mobile IA in them is superseded — keep the
> deck _layout_, use today's `Game|Missions|Hold|Comms|Nav` tabs).
> (1) Add a `DataTable` elemental to `src/components/elements/` with
> sortable labelled columns, density/overflow contracts, a11y header
> semantics, tests, and a Storybook story — this closes the C4 gap.
> (2) Restructure `DesktopDeck` toward v2: labelled top bar,
> lenses + route tray reusing `MapLensPills`/`RouteSheet`, context
> pane, docked console with real tables where `DockedConsoleTabs`
> already sits. (3) B6: introduce the ~1024px small-laptop breakpoint
> (two-column 768–1023) alongside the existing 1280px deck query
> (`Screen.tsx:81`) — no phone-layout changes below 768px. Engine and
> `src/app` view models unchanged; desktop renders existing engine
> state through existing read models. Acceptance: `DataTable` contract
> tests + story; desktop e2e geometry/a11y specs green at 1280×800 and
> the new breakpoint; screenshots mobile+desktop per CLAUDE.md rule 5
> (through `gh --attach`, never committed).

### P-23 — Desktop market + job-board tables (WI-16/B3/B4)

> Prompt: After P-22, give desktop first-class tables. (1) Market:
> render the existing `buildMarketRows` read model as a `DataTable`
> (symbol, name, rarity, bid, ask, ★/needed flags) with the trade
> ticket reusing `TradeSheet`/`TradeRow` logic — no second pricing
> path, no engine change. (2) Job board: decision table from
> `contractDecision.ts` (`crPerEnergy`, `feasibilityLine`) with route
> preview from the plotted course (`routeSheetView` read model).
> Mobile screens unchanged. Acceptance: shared read-model unchanged
> (prove by diff); desktop table tests assert the same numbers the
> mobile cards show; e2e desktop specs green; screenshots via
> `gh --attach`.

### P-24 — Desktop keyboard/pointer (WI-17/B5) + extras (WI-20/B7)

> Prompt: After P-22/P-23. (1) WI-17: global shortcuts `M` (map/nav),
> `S` (scan where legal), `Enter` (primary CTA), `Esc` (close sheet/
> popover), `/` (focus StarBot input) via one `useHotkeys`-style hook
> in `src/hooks/` — shortcuts dispatch the same actions the buttons do,
> never appear when typing in inputs, and every shortcut has a visible
> `kbd` hint on hover/focus. (2) WI-20: pick **one** extra per PR —
> Codex rail in the deck, log ticker, or drag route editing —
> starting with whichever P-22's context pane leaves room for; do not
> bundle all three. Acceptance: hook tests for modifier/typing/context
> rules; axe checks on touched surfaces; no shortcut fires an
> engine-illegal action (planner/state validation still applies).

### P-25 — New mechanics (WI-19/A13) — decision-gated, autopilot queue first

> Prompt: **Stop-and-ask gate first:** before writing code, confirm
> with the owner which single mechanic this PR implements; the
> candidates are (a) autopilot queue (queue planned actions from the
> advisor for later execution), (b) push arrival alerts, (c) Codex
> sets, (d) credit sinks / pirate rumours. Do not implement ship
> upgrades — forbidden by the anti-slop rules and dropped by the
> original review's own correction. Default recommendation if the
> owner is indifferent: (a) autopilot queue, because
> `src/playkit/autopilot/` already plans the steps and the executor
> can reuse its validation. Whatever is chosen: engine-first (new pure
> logic + reducer actions + save migration if needed), StarBot
> parity where the mechanic is chat-expressible (follow
> `new-starbot-command`), elemental UI only, endgame bot still wins
> headless. Push (b) additionally needs a service-worker subscription
> design reviewed before code. Acceptance: chosen mechanic playable
> end-to-end (or, for push, a reviewed design doc + permission-gated
> stub), full verify green, PR description records the decision.

### P-26 — CI P5: zero-manual-QA funnel audit

> Prompt: Audit-only sweep: prove (or refute) that the
> INSTALL_GATE → CODEX_VICTORY funnel has no manual-only blind spots.
> Coverage exists at both ends — headless
> `src/engine/endgameSimulation.playthrough.test.ts` and browser
> `tests/e2e/endgame.spec.ts` — but no gap-fill audit was ever produced.
> Walk every phase transition and minigame hand-off in the funnel
> against the e2e/unit coverage map; for each transition name the test
> that takes a real user gesture through it (synthetic-only counts as a
> gap, cross-reference P-08). Deliverable: a table appended to the PR
> description (transition → covering test → gesture type). If gaps are
> found, fix them in this PR only where the fix is a test; anything
> needing app changes becomes a follow-up listed in the table.
> Acceptance: table committed? No — PR-description-only is fine, but
> every gap either has a test in this PR or a named follow-up prompt
> appended to this punchlist.

---

## Appendix A — iOS viewport evidence (condensed from the deleted synopsis)

Device traces on iPhone 15 / iOS 27 (installed PWA) established: after a
keyboard open/close cycle the layout viewport can stick at 793px while
`100lvh` and `screen.height` stay 852; `dvh`/`innerHeight`/fixed-bottom
all report the stale 793; **no** `window.resize` settle event fires for a
finger pan, and a finger pan is what refreshes the viewport. Learned-
baseline and reset-on-dismiss designs were tried and removed (#229);
current code (`src/index.css:190-196`, `src/lib/viewportGapRecovery.ts`,
`src/hooks/useViewportGapRecovery.ts`) sizes the standalone shell from
`100lvh`, compares live `visualViewport.height` to that probe at mount
and on settle (scale guard ±0.01), nudges at most twice, and logs
`healed`/`still stuck`. Known limit: `position:fixed` content
(`ModalSheet`, update banner) anchors to the stale viewport until a heal
succeeds. P-01 is the remaining verification; Q-time variance across
iOS versions/devices is explicitly unverified.

Full attempt history: git log for the deleted synopsis and PRs
#75/#210/#222/#224/#229/#273/#278/#293.

## Appendix B — Archive map (where deleted docs' content lives now)

| Deleted doc                                                                                                                                         | Truth now lives in                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `UX_REVIEW.md`, `AI_HANDOFF_IMPLEMENTATION_PLAN.md`, `ADVERSARIAL_MOBILE_UX_REVIEW.md`, UX mockups/`img` m-series + `before/`                       | This punchlist (P-14, P-22…P-25) + code/tests; d1–d3 boards kept under `docs/UX/` as the desktop spec; audit detail in PR #294 |
| `starbot-second-phase-implementation-plan.md`, `ARCHITECTURE_UX_IMPROVEMENT_PLAN.md`, `chat-only-win-gaps-handoff.md`, `handoff/starbot-v3-pr2…pr6` | This punchlist (P-02, P-11, P-16, P-17) + `docs/starbot/COMMANDS.md` (generated) + tests citing US-CP/G-ids                    |
| `minigame-standardization-tickets.md`                                                                                                               | `src/minigames/host/README.md`, `registry.standard.test.tsx`, `.claude/skills/new-minigame/SKILL.md`; tail = P-18              |
| `testing-improvement-plan.md`                                                                                                                       | This punchlist (P-07…P-10, P-15) + `tests/e2e/helpers/layoutAudit.ts`                                                          |
| `react-architecture-review.md`                                                                                                                      | This punchlist (P-04, P-05, P-12, P-13, P-19…P-21)                                                                             |
| `ios-keyboard-bottom-gap-synopsis.md`                                                                                                               | Appendix A above + code comments in `viewportGapRecovery.ts`/`index.css`                                                       |
| `storybook-requirements.md`, `ci-speedup-muse-prompts.md`                                                                                           | `package.json`, `vite.config.ts`, workflows (reality superseded both)                                                          |

Still-live docs (not part of the punchlist): `docs/starbot/COMMANDS.md`
and `VERIFIED_PHRASES.md` (generated, test-enforced),
`docs/starbot/STATE_COMMAND_AUDIT.md`, `docs/starbot/confirmation-prompt.md`,
`docs/mutation-testing.md`.
