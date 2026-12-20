# Docs Implementation Gap Report

**Date:** 2026-12-15 · **Compared against:** `origin/main` @ `45c5119` (#293)
· **Scope:** every Markdown file under `docs/` (21 files), plus `docs/UX/img/`
and `docs/UX/mockups/` assets.

**Method.** Each doc was read item-by-item and every recommendation checked
against the source tree, tests, CI workflows, and `package.json` scripts on
remote main. Verdicts: **Implemented** (concrete code citation),
**Partial**, **Not implemented**, **Obsolete/superseded** (code moved another
way), **Unverifiable** (needs a device or a CI run). Headline claims were
re-spot-checked independently (effect count, PR13 expected-failure tests, T8
merge, result headlines).

**Reading note — do not sum the UX tables.** `UX_REVIEW.md` (A1–A13, B1–B7,
C1–C6) and `AI_HANDOFF_IMPLEMENTATION_PLAN.md` (WI-01–WI-20) describe the
_same_ scope twice: the plan is the review decomposed into work items.
`ADVERSARIAL_MOBILE_UX_REVIEW.md` overlaps both. Count the union once.

**Caveats.**

- StarBot's generated docs (`COMMANDS.md`, `VERIFIED_PHRASES.md`) were traced
  statically (generator tests + source data), not executed — the audit
  worktree had no `node_modules`. Verdicts there rest on the enforcing tests
  existing and matching, which a single `npx vitest run src/test/starbot`
  would confirm.
- Several "implemented" UI items are implemented in code but explicitly
  **not device-verified** (notably #293's viewport cure — the commit says so
  itself). Those are marked Partial/Unverifiable, not Done.
- At audit time `origin/main` itself fails `npm run typecheck`
  (`screenHelpContent.ts` still keys a `map` tab that #291 renamed to
  `nav` in `ShellTabId`). Pre-existing on main, unrelated to any doc;
  noted here so nobody mistakes it for fallout of the cleanup proposed
  below.

## Executive summary

| Cluster                                          | Implemented                                       | Partial           | Not implemented                                        | Headline                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------- | ----------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX (`UX_REVIEW` + handoff + adversarial, union)  | ~15 of ~26 findings                               | ~8                | ~5 (desktop WI-15–17/20, WI-19)                        | Mobile plan mostly shipped (#102–#170); desktop v2 and new mechanics never started                                                                   |
| StarBot                                          | 9 of 14 plan PRs, 6/6 UX stories, 7/7 audit fixes | PR6, PR7, PR8     | **PR13 chat-only win**, PR14 Arc Welder (no such game) | The one real blocker: the advisor never sells cargo, so chat-only runs go bankrupt                                                                   |
| Minigames standardization (T1–T8)                | 7                                                 | 1 (T7 sweep tail) | 0                                                      | Effectively complete — doc header still claims T8 is on an unmerged branch; it merged in #256                                                        |
| React architecture review (19 recs)              | 1 (P0-1)                                          | 3                 | 15                                                     | A live backlog, but its §0 baseline is stale (26 effects → **38** today, unguarded) and one premise ("zero error boundaries") was wrong when written |
| Testing improvement plan (BT-1…17)               | 4                                                 | 11                | 2                                                      | Roughly half shipped; the deployed artifact is still rebuilt rather than promoted from the tested one (BT-16)                                        |
| Mutation / Storybook / CI-speedup / iOS synopsis | mostly current                                    | —                 | CI P3 (dedupe Vitest)                                  | `mutation-testing.md` is accurate bar one line; the other three describe superseded systems                                                          |

**Net:** of the 21 docs, **2 are fully-lived references to keep untouched**
(generated StarBot docs), **3 are accurate living docs needing small fixes**
(mutation, state-command audit, confirmation prompt), **6 are effectively
complete and should be deleted or stubbed**, and the rest should be shrunk to
their still-open residue. §5 lists the exact disposition proposed for every
file; **nothing has been deleted yet — that step waits for agreement.**

## 1. Per-doc verdicts

### 1.1 `docs/UX/UX_REVIEW.md` — 11 implemented · 9 partial · 6 not

Implemented: A1 trust/copy sweep, A2/C1–C3 type floor + formatters + colour
roles, A6 market redesign, A8 spaceport hub tiles, A10 job board v2, A11
first-launch mission brief, B1 desktop legibility/a11y, C6 a11y baseline.

Partial: A3/WI-05 (HUD + Next strip shipped, but the five-tab IA was
**superseded** by #289/#291 — tabs are now `Game|Missions|Hold|Comms|Nav`,
`src/lib/shellTabs.ts`), A4 discovery moment (no Share), A5 warp/away
(no arrival push), A7 map (the "huge Evade!" target was superseded by the
Signal Jammer minigame), A9 Codex advisor (no double-tap zoom), A12 victory
trophy (unified `EndGameScreen` instead; no periodic-table hero, no Share
Codex), B2 Command Deck v2 (dense deck exists; v2 restructure does not),
C4 elementals (all exist except `DataTable`), C5 motion (spot-checked only).

Not implemented: **A13** new mechanics (autopilot queue, push alerts, Codex
sets, credit sinks — its ship-upgrade sink is obsolete by the doc's own
correction), **B3** desktop market table, **B4** desktop job-board table,
**B5** keyboard shortcuts, **B6** ~1024px breakpoint (deck query is still
`min-width: 1280px`, `Screen.tsx:81`), **B7** desktop extras (Codex rail,
log ticker, drag route editing).

Staleness hazard: the header still says "Review only. No `src/` files were
changed" and there is no status section, so nothing tells a reader that
WI-01…14 shipped.

### 1.2 `docs/UX/AI_HANDOFF_IMPLEMENTATION_PLAN.md` — 12 implemented · 3 partial · 5 not

WI-01–04, 06–12, 14 merged (#102–#170), including E1 on `playkit/autopilot`
(`advisor.ts:71`, `objective.ts:134`). WI-05 partial/superseded (above).
WI-13 partial (zoom remainder). WI-18 partial (trophy remainder).

Not implemented: **WI-15** Command Deck v2 + breakpoints, **WI-16** desktop
market/job tables, **WI-17** keyboard & pointer, **WI-19** new mechanics,
**WI-20** desktop extras. These five are the only precise specs for the
unbuilt desktop work — worth keeping in shrunk form.

Stale facts inside: §5's "no `playkit` path on main" / E1-blocker sequencing
(false now), §3.2's file inventory (`VictoryScreen.tsx`, `PirateScreen.tsx`
— gone), §1.3's 13-phase list (now 11 literals with `END_GAME`,
`gameStateMachine.types.ts:32-43`).

### 1.3 `docs/UX/ADVERSARIAL_MOBILE_UX_REVIEW.md` — 2 implemented · 8 partial · 0 not

Implemented: UX-01 usable iPhone viewport (code; device pass still owed —
see §3), UX-05 transit clarity.

The genuinely open, screenshot-evidenced defects are small and specific —
several were **reintroduced by the later minigame-shell refactor**:

- UX-04: the shared shell opens every minigame with **`Play`**
  (`MinigameStageShell.tsx`) while Scanr copy says "Tap Scan" — the exact
  verb mismatch this doc targeted.
- UX-06: results still render **`You won` / `You lost`**
  (`MinigameResults.tsx:30`) with an **`OK`** ack button, despite
  outcome/summary lines existing below the headline.
- UX-07: **`{n} units held`** and **`0 EN/m (Mining)`** still render
  unexplained (`MiningScreen.tsx`, pinned by its test).
- UX-03: route sheet reports whole-route cost, not the labelled first-hop
  cost asked for; UX-08: discovery hint is passive text, no
  "Follow next lead" action; UX-02: `Continue Route` CTA can still compete
  with the scan recommendation; UX-09: #284 dropped the 44px HUD touch
  floor (partial regression, Help pill wrapper kept 44px); UX-10: no single
  spec asserts recommendation↔CTA agreement.

### 1.4 `docs/UX/mockups/` and `docs/UX/img/` (12 MB, 51 images)

`mockups/` holds 14 boards; `img/after/` renders them 1:1; `img/before/`
holds 32 captures of the pre-review UI. The m01–m12/f1 boards depict shipped
or superseded UI (old tab bar, tug-of-war pirates, old victory screen).
**d1/d2/d3 are still the only visual spec for WI-15/16** — keep those three
until the desktop work lands; the m-series pairs and `before/` captures are
pure history once the review docs shrink.

### 1.5 `docs/starbot/starbot-second-phase-implementation-plan.md` — 9 implemented · 3 partial · 2 not (of PR1–PR14)

Implemented: PR1 greeting/policy, PR2 phase-aware status, PR3 mining
follow-up, PR4 universal fuzzy entities, PR5 inspection, PR9 time-aware
greetings, PR10 solver advisor (core), PR11 copy chat log, PR12
deterministic coverage (`commandReference.test.ts`).

Partial: **PR6** probe detail (findings names + retired-probe route were
never stored — honestly documented in `copilotProbes.test.ts:191-198`),
**PR7** contextual suggestions (input strip exists but `copilotSuggestions`
is a static list, not phase-filtered `getSuggestedActions`),
**PR8** help (≤8-line phase overview done; "What can I say?" aliases absent).

Not implemented: **PR13 chat-only win on ten seeds** — the harness exists
but both victory tests are `it.fails` (`copilotChatOnlyWin.playthrough.test.ts:283,302`);
every seed ends in `BANKRUPTCY` because the advisor never sells cargo
(`copilotChatOnlyWin.playthrough.test.ts:17-22`). **PR14 Arc Welder** — no such game
exists in `src/minigames/` (7 games, none of them Arc Welder); premise
obsolete.

False/stale inside: §1/rule 11 ("do not move into `src/starbot/`" — the
layering now mandates it), the release-gate checklist (all unchecked; most
are in fact satisfied), and the Future-work list (every item now
implemented: "Luna in Sol", price drill-down, Scan Ghost refusal,
misspelled verbs, "the closest one").

### 1.6 Other StarBot docs

| Doc                                                 | Verdict                                                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ARCHITECTURE_UX_IMPROVEMENT_PLAN.md` (US-CP-01…06) | **6/6 implemented** (dictation numbers, fail-closed guardrails, phase-scoped help, typo verbs, single-pass audit, locators/prices/anaphora)                                                                  |
| `STATE_COMMAND_AUDIT.md` (G1–G7)                    | **7/7 implemented**; one stale row — `scan frontier` exists (`COMMANDS.md:91`) despite §5 claiming indirect-only. §5's remaining gap list (dismissals, `TAP_ROUTE_NODE`) is still the only tracker for those |
| `chat-only-win-gaps-handoff.md` (G1–G8)             | 7 fixed; **G8 is the real PR13 blocker** (credit economy). Its "lose at INSTALL_GATE" and "no chat contract commands" claims are now false                                                                   |
| `confirmation-prompt.md`                            | Implemented; minor omissions — `acknowledge_result`/`scan_frontier` are direct, `load route`/`new run` ask-first, none listed                                                                                |
| `COMMANDS.md` (101 rows / 75 kinds)                 | Generated + test-enforced (`commandReference.test.ts` fails on drift). Spot-traced phrases all present; no command kinds in code missing from the doc                                                        |
| `VERIFIED_PHRASES.md` (97 rows)                     | Generated + test-enforced (`verifiedPhrases.test.ts`); all 97 rows trace to `src/test/starbot/verifiedPhrases.ts`                                                                                            |
| `handoff/starbot-v3-pr2…pr6`                        | PR2–PR5 outcomes verified in code; **pr6 has no outcome section** and the chain simply stops. Historical only                                                                                                |

### 1.7 `docs/minigames/minigame-standardization-tickets.md` — 7 implemented · 1 partial · 0 not

T1 held results, T2 chromeless `Screen`, T3 three-stage host shell, T4/T5
game migrations, T6 countdown audit, T8 contract/e2e lock-in — all
implemented with tests (`registry.standard.test.tsx`,
`tests/e2e/minigame-registry.spec.ts`, hold tests). The doc header still
says T8 is "implemented on `shell/minigame-standardization-t8`" — **false**;
T8 merged as #256 (`2b9c7c2`).

Partial: T7 configurability sweep. The shell half is done (reserved
`assistThresholdPercent` param); per-game ParamSpecs total 31, but "every
balance value" is not literal — e.g. Haxr `GROUP_SIZE`/`SCRAMBLE_INTERVAL_STEPS`
remain constants (`password-haxr/constants.ts`), Soldiering has 2 params.
The promoted-vs-exception table lives only in PR #255, not in-repo.

All 7 registered games exist on main (`CARGO_SNAG`, `CORE_IGNITION`,
`MINING_PROBE_LANDER`, `ORBITAL_PLANET_SCANR`, `PASSWORD_HAXR`,
`SIGNAL_JAMMER`, `SOLDIERING_CIRCUIT`); the full architecture the tickets
aimed at (composition root, host, sandbox, practice mode, lazy chunks,
deterministic kit) is present.

### 1.8 `docs/react-architecture-review.md` — 1 implemented · 3 partial · 15 not (of 19)

Implemented: **P0-1** React Compiler lint rules as errors
(`eslint.config.js:491-519`, #213).

Partial: **P0-3** jsx-a11y strict (scoped to drawer/StarBot files only;
`react/no-array-index-key`, `button-has-type`, `no-danger`,
`jsx-no-target-blank` absent), **P2-6** error boundaries (`FaultBoundary`
exists for minigames/drawer panels — contradicting the doc's "zero error
boundaries" claim — but no shell-level boundary in `App.tsx`, no
saved/Reload fallback), **P3-1** raw-timer lint (the named `LogTab`
`setTimeout` violation is gone; the rule was never written).

Not implemented: **P0-2** effect-budget guard (no
`scripts/guards/effectBudget.mjs`; count drifted **26 → 38 call sites in
26 files**, exactly the failure predicted), **P1-1** `gameStore`
(`usePersistentGame.ts` still 326 lines, 6 effects, both ref mirrors),
**P1-2** `tickClock`, **P1-3** ref-mirror deletion (all four survive),
**P1-4** runner key-remount dedupe, **P1-5** viewport stores,
**P2-1** `clockStore`, **P2-2** handler-side prepare, **P2-3** callback-ref
painters, **P2-4** `useUnmountCleanup`, **P2-5** Compiler transform pilot,
**P3-2** derive-during-render comments in `App.tsx`, **P3-3** React 19
idioms (`forwardRef` pervasive, no `useActionState`/`useDeferredValue`),
**P3-4** element-stories guard, **P3-5** story effect counting.

### 1.9 `docs/testing-improvement-plan.md` — 4 implemented · 11 partial · 2 not (BT-1…17)

Implemented: BT-2 overflow invariants (`documentGeometry.ts`), BT-3
`data-ux-critical` content, BT-11 app-shell/safe-area contract (since
evolved to `100lvh` sizing, #293), BT-12 screenshot baselines removed
(zero `toHaveScreenshot()` calls).

Partial (app side done, Storybook tier lagging — the recurring pattern):
BT-4 shared geometry audit (Storybook specs never call `auditLayout`),
BT-5 real hit-testing clicks (synthetic `dispatchEvent('click')` remains in
6 specs), BT-6 Storybook geometry tier (no shared geometry assertions or
coverage manifest), BT-7 per-element contracts (touch targets only),
BT-8 spacing contracts (ad hoc bounding boxes, no `data-ux-layout-group`),
BT-9 adversarial fixtures (isolated cases only), BT-10 viewport matrix
(Storybook still 390×844 only), BT-14 evidence bundle (Storybook failures
upload no artifact), BT-15 fast gates (no nightly expanded E2E matrix),
BT-1 Visual UX Contract (fragments in `CLAUDE.md:148`, `index.css:177-180`,
`layoutAudit.ts:1-18` — never written as the contract itself).

Not implemented: **BT-13** bounded adversarial AI UX review (nothing
consumes geometry evidence per PR), **BT-16** tested artifact == deployed
artifact (CI uploads `app-dist` and UAT consumes it, but
`deploy-pages.yml:36-45` **rebuilds from source** — the deployed `dist/`
is not the tested artifact), **BT-17** real-iOS device smoke suite (no
device/provider anywhere; unverifiable without one).

Beyond the plan: `fast-check` property tests exist and run in CI
(`gameStateMachine.fuzz/properties.*.test.ts`, `Engine & Fuzz Tests` job).

### 1.10 `docs/mutation-testing.md` — 5 implemented · 1 partial · 1 stale

PR job and weekly sharded job match the workflows precisely (changed-files
scoping, 25-min cap, artefact names, cache buckets, `MAX_SHARD_LINES=600`).
Stale: the doc says "engine only" but `stryker.config.mjs:20-23` also mutates
`src/minigames/**`; the measured runtimes/mutant-count table predates that
scope change and has no generating artifact in-repo.

### 1.11 `docs/storybook-requirements.md` — 1 implemented · 2 partial · 1 obsolete (of 4)

Implemented: built Storybook published under the app base on deploy
(`deploy-pages.yml:39-45`). Wrong as written: absolute `/` paths (actual
base is `/space-exploration-pwa/`), **Vaul** (not used — forbidden in
`stateLogger.ts:7`; drawer is custom `BottomDrawer`), and 15%/30% snap
points (actual states: collapsed / 50% / fullscreen).

### 1.12 `docs/ci-speedup-muse-prompts.md` — 2 implemented · 2 partial · 1 not (P1–P5)

Implemented: P1 (better than specified — classifier-gated steps instead of
a `paths:` filter, `storybook-audit.yml:39-82`), P2 (4-way UAT shard,
`app-dist` reuse, caches; wall-clock claim unverifiable without a CI run).
Not implemented: **P3** — Vitest still runs three times per PR (`--project=node`,
`--project=jsdom`, then full `test:coverage`). Partial: P4 (`check:fast`
exists as command + instruction; no husky pre-push hook; the named conflict
sources `CODEBASE_SNAPSHOT.md`/`DECISIONS.md` no longer exist in-tree),
P5 (funnel covered at both ends — `endgameSimulation.playthrough.test.ts` headless and
`tests/e2e/endgame.spec.ts` — but no gap-fill audit artifact). Its timings
and red-check screenshot describe a superseded CI.

### 1.13 `docs/ios-keyboard-bottom-gap-synopsis.md` — diagnosis resolved, cure device-unverified

§8's nine questions: Q2/Q3/Q5 **resolved in code** (level-triggered recovery
in `useViewportGapRecovery.ts:50-94`; `--shell-height: 100lvh` in standalone,
`index.css:190-196`, #293; `resetDisplacedScroll` removed), Q7 guard
implemented, **Q4/Q6 obsolete** (the machinery they ask about was deleted in
#229), **Q1/Q8/Q9 partial** — instrumentation and mount-time healing exist,
but the §9 next-trace protocol has no recorded result after #293 and the
release checklist (`:838-847`) is unchecked. The doc is append-only with
"last section wins" stratigraphy: §5 and §10 name deleted files
(`viewportHeight.ts`, `useAppViewportHeight.ts`, …) and misstate current
main.

## 2. What to implement next (ranked)

Ordered by leverage ÷ size, across all docs. Tiers are proposals — pick by
agreement, not obligation.

### Tier 0 — verification (no code)

1. **One physical-iPhone session** running the iOS synopsis §9 checklist
   post-#293 (BT-17 / UX-01): confirm the `100lvh` shell and the nudge heal
   on device, paste the trace into the synopsis. Closes the open tail of
   three docs at once; currently the single highest-value unverifiable item.

### Tier 1 — small, high-value

2. **StarBot PR13: finance-aware advisor** (G8). Teach the solver/advisor
   to sell cargo so chat-only runs stop ending in `BANKRUPTCY`; the harness
   and `it.fails` victory tests already exist
   (`copilotChatOnlyWin.playthrough.test.ts:283,302`) — this turns red tests green and
   completes the "win by chat alone" goal.
3. **Minigame results/call-to-action copy bundle** (UX-04/06/07): contextual
   result headline instead of `You won`/`You lost` (`MinigameResults.tsx:30`),
   ack button naming the next action instead of `OK`, shell verb matching
   the game's own verb (`Play` → `Scan` where the game says Scan), and
   plain-language labels for `units held` / `EN/m (Mining)`.
4. **React P2-6 shell error boundary** — wrap shell content in `App.tsx`
   with the existing `FaultBoundary` pattern + saved/Reload fallback;
   today a screen render crash can still white-screen the shell.
5. **React P0-2 effect-budget guard** — `scripts/guards/effectBudget.mjs`
   wired into `guards/run.mjs` + ratchet baseline. Count already drifted
   26 → 38; this is the prerequisite that makes every other React item
   safe to attempt.

### Tier 2 — medium, well-specified

6. **BT-16 promote the tested artifact** — deploy `app-dist` from the CI
   Production Build job instead of rebuilding in `deploy-pages.yml`
   (protected-config territory: needs the approved branch prefix).
7. **Storybook geometry completion** (BT-4/6/10 remainder): run
   `auditLayout` inside Storybook specs + a short-height (320×568) project.
8. **BT-5 remainder**: replace residual synthetic clicks in the six named
   specs with real locator clicks where hit-testing is the claim.
9. **BT-8 + BT-9 as one PR**: `data-ux-layout-group` on HUD/dock/modal
   groups + adversarial-content story variants through the geometry audit.
10. **CI P3**: one coverage-producing Vitest run feeding `diff-coverage`
    (or merged lcov) instead of three full runs. ~2 min/PR.
11. **StarBot PR7/PR8 remainders**: phase-filter suggestions
    (`getSuggestedActions` semantics) and the three "What can I say?"
    help aliases. Small parser/planner work.
12. **React P0-3 completion + P3-1**: extend jsx-a11y strict beyond
    drawer/StarBot, enable the four missing `react/*` rules, add the
    raw-timer/listener lint rule. Mostly mechanical lint-fix churn.
13. **React P1-3/P1-4**: delete the four ref-mirror effects; dedupe the
    runner's `runKey`/`startedKeyRef` — cheap, unblocks the "≤3 effects per
    hook" target.
14. **UX remainders bundle**: victory trophy polish (WI-18: Share Codex
    image, confirm-labelled New Run), Codex double-tap zoom (WI-13),
    first-hop vs total cost labelling (UX-03), "Follow next lead" action
    (UX-08).
15. **BT-1**: actually write the Visual UX Contract (content already exists
    scattered; cheap docs PR). **BT-14 remainder**: upload Storybook-audit
    failure artifacts, mirroring `ci.yml:565-577`.

### Tier 3 — large or needs a product decision

16. **Desktop program WI-15/16/17/20 (B2–B7)**: Command Deck v2 (needs a
    `DataTable` elemental first, C4 remainder), desktop market/job tables,
    keyboard shortcuts, ~1024px breakpoint, Codex rail/ticker/drag route
    editing. d1/d2/d3 mockups are the visual spec; keep them until built.
17. **WI-19 new mechanics (A13)**: autopilot queue, push alerts, Codex
    sets, credit sinks/rumours. Needs product decisions on scope (push
    implies a backend/SW subscription design).
18. **React structural items**: P1-1 `gameStore` + P1-2 `tickClock` (biggest
    win, ~7 effects and both mirror patterns, but do after P0-2), P2-5
    Compiler transform pilot.
19. **BT-13** adversarial review automation — recommend the doc's own
    fallback: a rubric template for UI PRs, not fragile CI integration.
20. **T7 tail** (optional): promote Haxr's remaining constants to ParamSpec
    if literal completeness is still wanted; record the exception table
    in-repo this time.

## 3. Proposed doc dispositions (awaiting agreement)

Nothing below has been executed. Each deletion/shrink lists the referrers
that must be fixed in the same PR, found by grepping for the doc's path.

### Delete outright (content fully implemented or superseded)

| File                                                                                           | Why                                                                                   | Referrers to fix in the same PR                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/starbot/ARCHITECTURE_UX_IMPROVEMENT_PLAN.md`                                             | US-CP-01…06 all implemented; ids survive in tests                                     | none found outside itself                                                                                                                                                                     |
| `docs/starbot/chat-only-win-gaps-handoff.md`                                                   | G1–G7 fixed; move the one G8 sentence into the shrunken plan (below)                  | comment in `src/lib/copilotChatOnlyWin.playthrough.test.ts:22`                                                                                                                                |
| `docs/starbot/handoff/starbot-v3-pr2…pr6-handoff.md` (×5)                                      | Outcomes verified in code; pr6 has no outcome; chain stops at PR6                     | none found outside themselves                                                                                                                                                                 |
| `docs/ci-speedup-muse-prompts.md`                                                              | P1/P2 done, P4 half-obsolete, premises stale; extract P3/P5 into §2 above first       | none found                                                                                                                                                                                    |
| `docs/storybook-requirements.md`                                                               | 2 of 4 claims wrong (absolute `/`, Vaul/snaps); deploy item already current behaviour | `README.md:215` link                                                                                                                                                                          |
| `docs/minigames/minigame-standardization-tickets.md`                                           | T1–T8 done (T7 tail noted in §2.20); header status false                              | `new-minigame` skill (`.claude/` + `.agents/` mirrors) cites its T3 section — repoint to `src/minigames/host/README.md` + `registry.standard.test.tsx`, or keep a ~10-line stub redirect file |
| `docs/UX/mockups/m*.html`, `f1-*.html`, `mock.*`, `docs/UX/img/before/`, m-series `img/after/` | Depict shipped/superseded UI; 12 MB of history                                        | `UX_REVIEW.md` inventory (§1.1 shrink) — remove together. **Keep d1/d2/d3 boards + sources** until WI-15/16 land                                                                              |

### Shrink to the still-open residue

| File                                                       | From → To               | Keep                                                                                                                                                                           | Fix alongside                                                                                                                                                                                                             |
| ---------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/starbot/starbot-second-phase-implementation-plan.md` | 930 → ~120 lines        | architecture-as-built, 12 rules, open items PR6-tail/PR7/PR8/PR13; drop PR14, §1 orientation, false checklist/future-work                                                      | `CLAUDE.md` StarBot Program section, `new-starbot-command` skill (×2 mirrors), `README.md:44` — repoint to `COMMANDS.md` as living reference                                                                              |
| `docs/UX/AI_HANDOFF_IMPLEMENTATION_PLAN.md`                | 1079 → ~300 lines       | status header table (WI-01–14 merged, WI-05 superseded), WI-15–20 specs, tokens, d1–d3 prototype map                                                                           | delete stale §§1–5 ground truth (E1 blocker, phase list, file inventory)                                                                                                                                                  |
| `docs/UX/UX_REVIEW.md`                                     | 533 → stub              | corrections block + open list (B2–B7, A12, A13 decisions)                                                                                                                      | `README.md:215` link                                                                                                                                                                                                      |
| `docs/UX/ADVERSARIAL_MOBILE_UX_REVIEW.md`                  | 500 → ~40 lines         | the residual defect list (§1.3 bullets) as tracked issues                                                                                                                      | —                                                                                                                                                                                                                         |
| `docs/ios-keyboard-bottom-gap-synopsis.md`                 | 933 → ~200 lines        | TL;DR rewritten to #293 state, §9 trace table, Attempt #7 design, release checklist, next-trace protocol                                                                       | code/test comments citing it (`src/index.css:187`, `src/lib/viewportGapRecovery.ts:4`, `src/test/shellHeightCss.test.ts:3`, `tests/e2e/iphone15-full-height.spec.ts:7`) — keep §9 numbering or update the four references |
| `docs/testing-improvement-plan.md`                         | 486 → live checklist    | mark BT-2/3/11/12 done (delete prompt bodies), keep BT-1, 5–10, 13–17 open                                                                                                     | —                                                                                                                                                                                                                         |
| `docs/react-architecture-review.md`                        | 403 → annotated backlog | delete done P0-1, recount §0 baseline (38 effects / 26 files), drop obsolete `useViewportResetOnKeyboardDismiss` row, fix "zero error boundaries", annotate each item's status | —                                                                                                                                                                                                                         |

### Keep as living docs (small fixes only)

| File                                              | Fix                                                                                                                                            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/starbot/COMMANDS.md`, `VERIFIED_PHRASES.md` | None — generated and test-enforced; deleting breaks `commandReference.test.ts` / `verifiedPhrases.test.ts` and the `new-starbot-command` skill |
| `docs/mutation-testing.md`                        | One-line scope fix (`src/minigames/**` added); delete or date-stamp the stale runtimes/counts table                                            |
| `docs/starbot/STATE_COMMAND_AUDIT.md`             | Fix the `scan frontier` row (§5)                                                                                                               |
| `docs/starbot/confirmation-prompt.md`             | Add `acknowledge_result` / `scan_frontier` (direct) and `load route` / `new run` (ask-first)                                                   |

## 4. Suggested execution order after agreement

1. **Docs cleanup PR** (docs-only): the deletions/shrinks in §3, with all
   referrer fixes in the same diff. Git history preserves everything
   removed; no code behaviour changes.
2. **Tier 1 bundle** (§2 items 2–5) as separate PRs per `CLAUDE.md` workflow:
   PR13 finance-aware advisor first (tests already red-by-design), then the
   copy bundle, shell error boundary, effect-budget guard.
3. **Tier 0 device session** whenever a physical iPhone is available —
   independent of code PRs.
4. **Tier 2/3** by product appetite; WI-15–20 and WI-19 need explicit
   go/no-go (and the d1–d3 mockups stay until then).
