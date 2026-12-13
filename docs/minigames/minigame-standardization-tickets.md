# Minigame Standardization — Architecture Review & Change-Ticket AI Prompts

Status: **report only**. This document is the review and the sequenced set of change
tickets. No game code changes in the ticket that produced it; each ticket below is
executed as its own PR.

Progress: T1–T7 merged (#247–#255). T8 (contract, e2e journey, docs lock-in) is
implemented on `shell/minigame-standardization-t8`: `summarizeResult` is a required
`MinigameView` member, `registry.standard.test.tsx` asserts the three-stage standard
per game, the e2e registry spec walks the Flip journey for every game plus one Play
journey per archetype at phone and desktop widths, and the scaffold emits a compliant
instruction descriptor and `summarizeResult`. The `new-minigame` skill (`.claude/skills/new-minigame/SKILL.md`,
mirrored at `.agents/skills/new-minigame/SKILL.md`) has been updated to describe the
target pattern as the standard new games must follow.

Owner decisions baked into every ticket (2026-12-12):

1. **Three sub-screens, one shared screen component.** Every minigame run is
   Instructions → Playing → Results, all inside the standard reusable `Screen`.
2. **Instructions** shows the Top HUD and the bottom drawer (normal chrome). Its body
   is the middle dynamic section. The CTA stack at the bottom has exactly two buttons:
   **Play** and **Flip a Quark** (the existing seeded d100 assist, renamed in copy).
   No Back button.
3. **Playing** is the only chromeless phase: no Top HUD, no bottom drawer, no hint/help
   bar — on phone **and** on the ≥1280px desktop deck. It is a full-screen experience
   with **no exit**: the player cannot quit mid-game, so every arcade scene must end
   by its countdown timer if not sooner. (Today only Lander has an abort; that button
   goes away. The engine `MINIGAME_ABORT` action stays for internal/fault paths.)
4. **Results** shows normal chrome again, summarizes the outcome — the Flip-a-Quark
   d100 roll, or the played run's result — and has one **OK** button in the bottom CTA
   stack. Pressing OK returns the player to the engine state flow.
   The result is **held by the engine** (`pendingResult`): judging on
   `MINIGAME_SUBMIT` / `MINIGAME_ASSIST` / `MINIGAME_ABORT` no longer settles-and-leaves
   instantly; it parks the outcome in the `MINIGAME` phase until OK acknowledges it.
5. **Maximal configurability.** Every balance value that affects player success or
   ergonomics (timings, speeds, sensitivities, sizes, frequencies, thresholds) becomes
   an integer `ParamSpec` editable in the Debug tab (Developer menu), applicable to the
   next run. Render-only values stay constants.
6. **Results content** is generic (won/lost, final mode, steps/time, d100 roll vs
   threshold when flipped) plus up to ~3 per-game summary lines supplied by the game.

---

## 1. Review findings (evidence, 2026-12-12)

### Do all minigames already use the same underlying screen component?

**Half yes.** There is one shell and one host, but the three-phase pattern does not exist yet:

- **One shell:** `App` → `renderShellScreen` (`src/app/renderScreens.tsx`) → `renderShell`
  (`src/app/renderShell.tsx`) → `Screen` (`src/components/layout/Screen.tsx`) for every
  phase including `MINIGAME`. `renderMinigame`/`renderMinigameDock`
  (`src/app/renderPhases.tsx`) pick the game from `MINIGAME_UIS`.
- **One host:** `MinigameHost` (`src/minigames/host/MinigameHost.tsx`) runs any sim at a
  fixed step; `createMinigameUi` wraps a `MinigameView` + dock text into the
  `{ Container, Dock }` pair; `AssistDock` is the shared d100 dock. This part is genuinely DRY.
- **Per-game views:** each game still hand-rolls its middle content (`*HostView.tsx` /
  `*Screen.tsx` ×7). That is correct for gameplay, but everything _around_ gameplay
  (instructions, chrome, CTA stack, results) is also per-game or missing.

### Per-game state today

| Game                 | Briefing/instructions                 | Exit during play                     | Countdown guarantee                            | Params in Debug tab | Outcome surface today             |
| -------------------- | ------------------------------------- | ------------------------------------ | ---------------------------------------------- | ------------------- | --------------------------------- |
| Cargo Snag           | **none** — clock runs on entry        | none                                 | window closes; `maxSteps` = MAX window + surge | 2                   | return to port, log row           |
| Core Ignition        | briefing overlay (`MinigameBriefing`) | none                                 | `TIMED_OUT` at 20 s                            | 1                   | in-view `OutcomeBanner`           |
| Mining Probe Lander  | briefing overlay                      | **Abort Landing button (only game)** | `LANDER_MAX_STEPS` = 7200 steps = **120 s**    | 2                   | lost-landing notice back in orbit |
| Orbital Planet Scanr | **none**                              | none                                 | `LOST` at 10 s                                 | 1                   | lost-scan notice back in orbit    |
| Password Haxr        | briefing overlay                      | none                                 | TTL expiry (max-steps ceiling)                 | 1                   | destination screen / log          |
| Signal Jammer        | **none** (stakes banner in-view)      | none                                 | `TIMED_OUT` at 10 s                            | 1                   | `PIRATE_LOSS` screen              |
| Soldiering Circuit   | **none**                              | none                                 | window steps (18 s)                            | 1                   | in-view verdict line              |

### Structural gaps the tickets must close

1. **No results stage anywhere.** `src/minigames/host/README.md` states it as a decision:
   "There is no outcome screen in the host: the reducer settles the run at the finish."
   `MinigameHost` stage is only `ready | playing | done`, and `done` is the instant the
   log is submitted and the reducer moves the ship on. A results sub-screen therefore
   requires the engine hold (decision 4) — a UI-only delay would let the screen show a
   verdict the reducer's replay might not agree with, and mishandle practice/fault runs.
2. **`Screen` cannot hide the drawer or the help bar.** It has `showStatusBar` only.
   `ScreenColumn` always renders `HelpSlot` + drawer spacer + `BottomDrawer`; desktop
   always renders `DesktopDeck`. Chromeless Playing needs a real chrome variant in
   `Screen`, driven per minigame stage, on both layouts.
3. **Stage lives in the wrong layer for chrome/CTA control.** `started/finished` are
   local state in `MinigameHost`, while the CTA dock (`AssistDock`) and the `Screen`
   chrome are rendered by the shell. Instructions needs Play/Flip in the shell's
   `actionDock` slot and Results needs OK there — so stage must be lifted to a host-side
   wrapper that owns the `Screen` variant + dock per stage, not buried in `MinigameHost`.
4. **The d100 dock is visible during play today** (`renderMinigameDock` is the shell
   action dock for the whole `MINIGAME` phase). Decision 2 moves Flip-a-Quark to
   Instructions only; decision 3 removes any dock during play.
5. **Zoom-out duplication:** briefing copy is inline JSX in 3 of 7 `HostView`s
   (`CoreIgnitionHostView`, `LanderBriefing`, `HaxrBriefing`), absent in 4; stakes lines
   exist only for Jammer (`PirateScreen`) and, via `stakes` prop, conceptually for others.
   Target: one `instructions` descriptor per game (title, body lines, stakes, controls),
   rendered by one shared host component.
6. **Configurability is thin:** 9 `ParamSpec`s total across 7 games. Durations are
   hard-coded constants everywhere (10 s Jammer/Scanr, 18 s Soldiering, 20 s Core, 120 s
   Lander ceiling), every `D100_SUCCESS_THRESHOLD` is a fixed `50` in `def.ts` outside the
   param system (`assistRoll(key)` takes no setup), and physics/bands/gaps/scramble rates
   are constants. Two contract facts shape the fix:
   - `MinigameSim.maxSteps` is a **static** number and log normalization truncates to it,
     so a tunable countdown must live in the seeded **config** with the static ceiling at
     the param maximum (Cargo Snag and Haxr already work this way).
   - `ParamSpec` is integer-only; float knobs (Jammer Hz steps, Lander units/metre) must
     be re-expressed as percent/step integers, never by widening the spec type.
7. **Countdown visibility is uneven:** Soldiering has `WindowClock`, Jammer computes
   remaining seconds, others show windows/progress differently or not at all. With no
   mid-game exit, a visible countdown in every arcade view is part of the standard.

---

## 2. Target pattern (the standard all tickets implement)

```mermaid
flowchartLR
  A["Engine:<br/>beginMinigame<br/>attempt burned, key+params fixed"] --> B["INSTRUCTIONS<br/>chrome: HUD + drawer + help bar<br/>middle: instructions text<br/>CTA stack: Play | Flip a Quark"]
  B -- Play --> C["PLAYING<br/>NO chrome (phone + desktop)<br/>no dock, no exit<br/>sim countdown always ends run"]
  B -- Flip a Quark --> D["Engine: seeded d100<br/>MINIGAME_ASSIST"]
  C -- sim terminal / countdown<br/>MINIGAME_SUBMIT --> E["RESULTS (held)<br/>chrome: HUD + drawer + help bar<br/>middle: summary (+per-game lines)<br/>CTA stack: OK"]
  D --> E
  E -- MINIGAME_ACKNOWLEDGE_RESULT --> F["Engine applies onWin/onLose exactly once<br/>or practice: return to origin phase"]
  F --> G["Engine flow resumes<br/>(destination screen, PIRATE_LOSS, notices…)"]
```

Rules that follow from the diagram (each ticket's acceptance checks reference these):

- The engine stays the only judge. Results **reads** the held `pendingResult`; it never
  recomputes a verdict. OK is the only way out of Results.
- Flip-a-Quark is `MINIGAME_ASSIST` with new copy. It is offered **only** on Instructions.
  Engine-side it remains accepted whenever a run is active with no pending result
  (defence in depth; sandbox/fault paths rely on it), but no UI surfaces it during play.
- Practice (Debug-tab) runs follow the same three stages and OK returns to the origin
  phase applying no effects — updating `settle()`'s practice branch, not bypassing it.
- Sandbox/Storybook keep judging through the game's own `judge` (`SandboxVerdict`);
  they are not routed through `pendingResult`.
- `MINIGAME_ABORT` is no longer dispatched by any player-facing button. It remains the
  engine's internal "run is lost" path (fault-adjacent flows, landing-abort tests).

---

## 3. How to use these tickets

Run them **in order**. Each is a self-contained, copy-paste AI prompt. Scope rules from
`CLAUDE.md` apply per ticket: a per-game ticket (`game/<slug>` branch) may touch only
that game's slice, its story, and its generated registry lines via `npm run minigames:sync`;
foundation tickets (T1–T3, T8) are `shell/` owner PRs touching engine/host/layout.
Every ticket ends with `npm run verify` (plus `npm run check:fast` before push) and a
Draft PR per the PR workflow. UI tickets include screenshots per PR rule 5.

---

### T1 — Engine: hold the result until OK (`shell/`)

> **Prompt:** In the Space Exploration PWA, change the minigame engine so a finished run
> is held for acknowledgement instead of settling instantly. Context: read
> `src/engine/gameStateMachine.minigames.ts` (`settle`, `handleMinigameSubmit`,
> `settleByAssist`, `failActiveMinigame`), `MinigameResult`/`MinigamesState` in
> `src/engine/minigames/minigame.types.ts`, and the `MINIGAME_*` actions in
> `src/engine/gameStateMachine.types.ts`. Requirements:
>
> 1. Add `pendingResult` to `MinigamesState`: the `MinigameResult` plus everything needed
>    to apply the outcome later exactly once (the outcome info differs per binding —
>    e.g. Cargo Snag grants from the played final state — so the held value must carry
>    what `settle()` builds today as `MinigameOutcomeInfo`). Plain JSON only; old saves
>    without the field must load (absent = null), following the `lastResult` precedent.
> 2. `MINIGAME_SUBMIT`, `MINIGAME_ASSIST` and `MINIGAME_ABORT` (alias `PIRATE_BREACH`)
>    now judge/roll as today, then store `pendingResult` and **stay in the binding's
>    phase** with `active` retained-or-cleared per your design note — but no `onWin`/
>    `onLose` effects run yet. The FAULT path (judge throws → d100 decides) parks a
>    pending result identically.
> 3. New action `MINIGAME_ACKNOWLEDGE_RESULT`: if a pending result exists, apply
>    `binding.onWin/onLose` exactly once with the held outcome info, move to the
>    destination phase exactly as today's `settle()` does (including the practice
>    branch: return to origin phase, mark `practice: true`, apply nothing), set
>    `lastResult`, clear `pendingResult`. Acknowledge with nothing pending is a no-op
>    returning the same state. A second acknowledge is a no-op.
> 4. `beginMinigame` clears `pendingResult` (and keeps clearing `lastResult`/`lastAssist`
>    as today). Nothing in the tick, StarBot, or autopilot paths may acknowledge on the
>    player's behalf; check `src/playkit/autopilot` and the endgame simulation — if the
>    headless bot parks forever, teach it to acknowledge after reading the result (that
>    is the engine-flow equivalent of pressing OK) and say so in the PR.
> 5. Keep `lastResult` semantics byte-compatible for existing readers (orbit notices,
>    `PIRATE_LOSS`, log wording): it is now written at acknowledgement, not at submit.
>    Call out in the PR any reader that assumed submit-time visibility.
>
> Acceptance: engine tests cover submit-win, submit-lose, assist-win, assist-lose,
> abort, fault→assist, and practice for each path: after the finishing action the phase
> is still the minigame phase, no outcome effect has been applied (assert credits/cargo/
> phase unchanged), and only after `MINIGAME_ACKNOWLEDGE_RESULT` does the state match
> what today's `settle()` produced. Double-acknowledge and acknowledge-without-pending
> return the identical state. Fuzz/invariant suites (`gameStateMachine.fuzz.test.ts`,
> `.invariants.test.ts`) updated for the new action. `npm run verify` green; run
> `npm run test:mutation` once (engine changed). Do not touch any game slice.

### T2 — `Screen`: a chromeless variant for fullscreen play (`shell/`)

> **Prompt:** In the Space Exploration PWA, add a chrome variant to the shared layout
> shell so a screen can render with **no Top HUD, no bottom drawer, no help bar — on
> phone and on the ≥1280px desktop deck**. Context:
> `src/components/layout/Screen.tsx` (note `showStatusBar` hides only the HUD today),
> `src/components/layout/ScreenParts.tsx` (`ScreenColumn` always renders `HelpSlot`,
> the drawer spacer and the drawer), `src/components/layout/DesktopDeck.tsx`.
> Requirements:
>
> 1. Replace/augment `showStatusBar` with an explicit variant, e.g.
>    `chrome?: 'full' | 'none'` defaulting to `'full'`, keeping existing callers
>    (`INSTALL_GATE` hide-HUD behaviour) working byte-identically. Decide in a short
>    design note whether `showStatusBar` stays as a deprecated alias or is migrated —
>    do not leave two competing switches.
> 2. `chrome='none'`: no `TopHudBar`/status slot (including no slim menu row), no
>    `HelpSlot`, no drawer tab-bar spacer, no `BottomDrawer`, and **no `DesktopDeck`**
>    (no map pane, no docked console, no next strip) — the child fills the viewport
>    (`h-dvh`) on both layouts. The drawer must not be mounted twice or kept alive
>    hidden; state that lost on unmount is acceptable only because the minigame shell
>    (T3) owns stage-driven remounting — verify drawer compose state (chat draft etc.)
>    impact and note it in the PR.
> 3. Keyboard-open behaviour and the `inert`-when-covered logic must not regress for
>    `chrome='full'`.
> 4. Elemental/design-system rules apply: semantic tokens only, no hardcoded colours,
>    no new `<style>`.
>
> Acceptance: `Screen.test.tsx` (and deck tests) assert absence of HUD/drawer/help
> (`screen-main`, drawer testids, `TopHudBar` landmark) under `chrome='none'` at phone
> and ≥1280px widths, and unchanged behaviour by default. Add/update a Storybook story
> under `src/stories/` showing both variants. `npm run verify` green. No minigame code
> in this ticket.

### T3 — Host: three stages, shared Instructions & Results screens, CTA stacks (`shell/`)

> **Prompt:** In the Space Exploration PWA, standardize every minigame run into
> Instructions → Playing → Results inside the shared `Screen`. Context:
> `src/minigames/host/` (`MinigameHost.tsx`, `hostTypes.ts`, `Briefing.tsx`,
> `AssistDock.tsx`, `createMinigameUi.tsx`), `src/app/renderPhases.tsx`
> (`renderMinigame`/`renderMinigameDock`), `src/app/renderScreens.tsx` `MINIGAME` case,
> `src/app/renderShell.tsx`, and T1/T2 above (engine `pendingResult` +
> `MINIGAME_ACKNOWLEDGE_RESULT`; `Screen` chrome variant) — land this after them, or
> stack on their branches. Requirements:
>
> 1. **Lift stage ownership out of `MinigameHost`** into a host wrapper (working name
>    `MinigameStageShell`) that the shell mounts for the `MINIGAME` phase _instead of_
>    wrapping it in the always-chromed `renderShell` Screen. It owns: stage
>    (`instructions | playing | results`), the `Screen` chrome variant per stage
>    (`full` → `none` → `full`), and the `actionDock` CTA stack per stage. The per-game
>    `Container` still runs the sim via `MinigameHost`; the wrapper is game-blind.
> 2. **Instructions stage:** middle dynamic section = shared `MinigameInstructions`
>    component rendering the game's instruction descriptor (see 5): title, stakes line
>    when present, body paragraphs/bullets, controls line. CTA stack, in order:
>    **Play** (primary `ActionButton`, starts the host clock — replaces the in-view
>    `MinigameBriefing` button) and **Flip a Quark** (secondary `ActionButton` with the
>    d100 icon and threshold text from the game's dock text; dispatches
>    `MINIGAME_ASSIST`). No other buttons. Exactly two CTAs.
> 3. **Playing stage:** `chrome='none'`, **no action dock at all** — no Flip, no Abort,
>    no exit affordance. The game's view fills the screen. (This retires `AssistDock`
>    from the playing phase; delete or repurpose it — do not leave a second dock path.)
> 4. **Results stage:** entered when the engine holds a `pendingResult` (the shell reads
>    it from game state; the wrapper must not infer the verdict locally). Middle =
>    shared `MinigameResults`: Won/Lost heading, humanized final mode, steps/time when
>    the result carries them, and — for flips/faults — "Quark flip: rolled X, needed
>    Y+" from `lastAssist`/the held roll. CTA stack: **OK** only, dispatching
>    `MINIGAME_ACKNOWLEDGE_RESULT`.
> 5. **Game-facing contract** (`hostTypes.ts`): extend `MinigameView` (or the
>    `createMinigameUi` arguments) with required `instructions` content and optional
>    `summarizeResult(heldResult, finalState?) → readonly string[]` (≤3 lines; generic
>    lines come from the shared component). Migrate the three existing briefings'
>    copy into descriptors in this ticket only if needed to keep the suite green —
>    per-game migration is T4/T5; a temporary adapter for un-migrated games must be
>    deleted by T5, and the PR must list it as such.
> 6. Practice runs and the FAULT path render the identical three stages; OK behaviour
>    is entirely the engine's (T1). Sandbox (`MinigameSandbox`) keeps its own verdict
>    UI and is explicitly out of scope.
> 7. Update `src/minigames/host/README.md`: the "no outcome screen" paragraph is
>    replaced by the three-stage description.
>
> Acceptance: host tests drive one exemplar game through all three stages asserting
> chrome presence/absence per stage (phone + desktop widths), CTA contents per stage
> (Play+Flip / none / OK), Flip dispatching `MINIGAME_ASSIST` without starting the sim
> clock, Play holding then starting the clock, Results appearing only from the held
> engine result, and OK dispatching `MINIGAME_ACKNOWLEDGE_RESULT`. Keyboard/screen-reader:
> CTAs are real `ActionButton`s reachable in order; results heading is a live region.
> `npm run verify` green. Screenshots (mobile + desktop) of all three stages attached
> to the PR per `CLAUDE.md` PR rule 5.

### T4 — Migrate the briefed games (Core Ignition, Lander, Password Haxr) (`game/<slug>` ×3)

> **Prompt (run once per game, branch `game/<slug>`):** Migrate `<Game>` to the standard
> three-stage pattern from T3 (`docs/minigames/minigame-standardization-tickets.md` §2).
> Touch only `src/minigames/<slug>/**` and its story; shared registry lines only via
> `npm run minigames:sync`. Requirements:
>
> 1. Move the existing briefing copy out of the `HostView`/`*Briefing.tsx` into the
>    game's instruction descriptor (title, body, controls; stakes line if the game has
>    one — Lander: safety/cost of failure). Delete the in-view `MinigameBriefing`
>    overlay and its now-dead wrapper components/tests.
> 2. The play view must be genuinely full-screen: no internal header chrome that
>    duplicates the HUD (Lander telemetry stays — it is gameplay state, not chrome;
>    judge each element and note keeps/removals in the PR), and a visible countdown
>    (T6 supplies the value; if T6 has not landed for this game, show the existing
>    remaining-time reading and flag it).
> 3. Remove any in-view start/abort buttons the stage shell now owns (Lander:
>    "Abort Landing" dock text and its `useControls` abort path wiring in UI only —
>    the engine action stays).
> 4. Add `summarizeResult` lines from data the game already exposes (Lander: touchdown
>    speed/landing verdict detail available from final state; Core: burn banked vs
>    target; Haxr: slots cracked). One to three lines, plain readings via the existing
>    pure view helper (`*View.ts`) — no sim logic in UI.
> 5. Update the game's UI tests: instructions descriptor rendered by the shared
>    component, no overlay present at mount, countdown visible while playing.
>
> Acceptance: `npm run minigames:check` and `npm run verify` green; oracle/fixture/
> golden unchanged unless a verdict legitimately changed (then follow the skill's
> `simRevision` + re-record procedure and justify in the PR). Storybook Playable story
> shows Instructions → Playing → Results. Human playtest note (390px ergonomics) in PR.

### T5 — Migrate the unbriefed games (Cargo Snag, Orbital Planet Scanr, Signal Jammer, Soldiering Circuit) (`game/<slug>` ×4)

> **Prompt (run once per game, branch `game/<slug>`):** Give `<Game>` the same standard
> three-stage pattern as T4 — it currently has **no** instructions screen, so you are
> authoring one. Touch only `src/minigames/<slug>/**` and its story. Requirements:
>
> 1. Write the instruction descriptor from the game's existing rules copy sources:
>    constants doc-comments, `PirateScreen` stakes/headline (Jammer), status-line
>    wording, and outcomes in `def.ts` (what winning/losing does). Title, 2–5 short
>    body lines (goal, controls, how the run ends), stakes line where losing costs
>    something. Keep it factual — every claim must already be true of the sim.
> 2. Jammer specifically: move "Pirate Interception!" + the at-stake cargo line out of
>    `PirateScreen`'s play view into the instructions descriptor (stakes) and results
>    summary (toll taken, via `summarizeResult`); the play view keeps scope/sliders/
>    clock only. Keep `ambushStakes` computed exactly as today.
> 3. Cargo Snag / Scanr / Soldiering: no overlay to remove; add the descriptor, wire
>    `summarizeResult` (Cargo: elements locked; Scanr: resolution reached; Soldiering:
>    nodes energized / fault reached) from the pure view helper.
> 4. Full-screen play view + visible countdown per T4/T6 rules.
>
> Acceptance: same gates as T4, plus: the shared contract/host tests pass with **no**
> temporary adapter left for this game (T3's adapter must be deletable game-by-game as
> T4/T5 land). Playtest note in PR.

### T6 — Countdown audit: every arcade scene ends by its timer (`game/<slug>` ×7, or one `shell/` engine-only pass first)

> **Prompt:** Audit all seven minigames (`docs/minigames/minigame-standardization-tickets.md`
> §1 table) against the rule "no mid-game exit exists, so every sim must terminate by
> its countdown if the player does nothing". Context: each `sim.ts` `maxSteps`/
> terminal logic and the contract in `src/test/minigameContract.ts`. Requirements:
>
> 1. For each game prove (test, not prose) that the idle/no-input log reaches a terminal
>    losing state at or before the countdown, and that the countdown the player sees
>    equals the sim's limit. Known attention points: Lander's ceiling is 7200 steps
>    (120 s) — flag for the owner whether the _displayed_ countdown should be that
>    ceiling or a shorter design duration (T7 makes it a param either way; do not
>    silently change balance in this ticket); Haxr/Cargo ceilings are param-maxima,
>    verify the config-carried limit is what terminates the sim.
> 2. Every play view shows the remaining countdown (reuse `WindowClock`/
>    `ProgressMeter` patterns; one reading, updated by the existing HUD-rate painter
>    plumbing — no new timers, no per-frame React state).
> 3. Where a sim can wander past the visible window (surge bonuses extending Cargo's
>    window are the known case), the visible countdown must reflect extensions.
>
> Acceptance: contract suite gains (or confirms) an idle-termination assertion per game;
> any sim change bumps that game's `simRevision`, re-records fixture + golden via the
> skill procedure, with the verdict change justified in the PR. `npm run verify` green.

### T7 — Configurability sweep: every balance value becomes a `ParamSpec` (`game/<slug>` ×7 + one `shell/` for the assist threshold)

> **Prompt (shell part first):** In the Space Exploration PWA, make the d100 assist
> threshold tunable per game. Today `assistThreshold` is a fixed `def` field (50 in all
> seven games) and `assistRoll(key)` in `src/engine/minigames/bind.ts` takes no setup.
> Change the binding so the roll resolves its threshold from the run's resolved params
> (add a reserved param id, e.g. `assistThresholdPercent`, or a documented mechanism of
> equal standing — your design note must cover: old saves, practice runs, the FAULT path,
> sandbox/stories, and `src/test/minigameContract.ts` sampled-key assumptions). The
> Debug tab must then show the threshold stepper for every game with no Debug-tab code
> changes (it already renders `ParamSpec`s generically — verify, don't assume).
>
> **Prompt (per game, branch `game/<slug>`):** Promote `<Game>`'s balance constants to
> integer `ParamSpec`s so everything affecting player success or ergonomics is editable
> in the Debug tab. Work through `constants.ts` value by value; for each, either add a
> spec (id, label, unit, min/max/default from the current constant, one-sentence effect)
> or record a one-line render-only exception in the PR table. Starting points to judge,
> not a checklist to rubber-stamp: durations/countdowns (all games), Cargo `MATCH_REQUIRED`/
> mismatch highlight/surge bonus/board+element counts, Core bands/falloff/drifts/control
> effects (permille integers), Lander accel/burn/fuel/pad tolerance/start offsets,
> Scanr scan-gap range, Haxr code length/group size/scramble interval, Jammer slider and
> target ranges (re-express floats as percent/step integers), Soldiering window (already
> derives from duration). Rules: integer-only specs; tunable durations live in the seeded
> config with the sim's static `maxSteps` ceiling at the param maximum (see §1.6);
> `configFor` reads params, constants keep defaults via the spec defaults where the
> codebase already does so. The oracle (`solve`) must win at every param corner — extend
> ranges only where it does, and let the contract suite's corner sampling prove it.
> Bump `simRevision` and re-record fixture/golden only where a default verdict actually
> changes; changing a default is a balance change needing owner approval — flag, don't fold in.
>
> Acceptance: Debug tab lists the new steppers (story/e2e evidence), `minigames:check`
>
> - contract corners + `npm run verify` green, diff-coverage ≥85% on new lines, and the
>   PR contains the value-by-value table (promoted vs render-only exception).

### T8 — Contract, e2e journey, and docs lock-in (`shell/`)

> **Prompt:** Lock the standard in. Context: `src/test/minigameContract.ts`,
> `tests/e2e/minigame-registry.spec.ts`, `src/minigames/session.registry.test.ts`,
> `.claude/skills/new-minigame/SKILL.md`. Requirements:
>
> 1. Contract suite: every registered game must provide non-empty instructions content
>    and a `summarizeResult` returning ≤3 lines for a won and a lost held result;
>    assert the shared three-stage UI mounts for each game in the sandbox/story harness.
> 2. E2E (geometry/ARIA only, no pixel snapshots): one journey per archetype —
>    instructions visible with chrome → Play → chrome absent, countdown visible →
>    force terminal → results with chrome → OK → back in engine flow — plus the Flip
>    path (instructions → Flip → results showing roll vs threshold → OK). Cover phone
>    (390×844) and desktop (1280×800) widths for the chrome assertions.
> 3. Delete T3's temporary un-migrated-game adapter if any remains; update
>    `src/minigames/host/README.md` and the `new-minigame` skill so the standard is the
>    documented default (instructions descriptor required; flip on instructions only;
>    results via held engine result; balance values as `ParamSpec`s).
> 4. `scripts/minigames:soak` still passes; note win-rate movement in the PR if T7
>    landed defaults changed.
>
> Acceptance: `npm run verify`, `npm run test:e2e`, Storybook build + e2e green;
> screenshots of one full journey (mobile + desktop) attached to the PR.

---

## 4. Risks & deferred items

- **Save compatibility:** `pendingResult` is additive (absent = null) like `lastResult`;
  T1 must prove a save captured mid-`MINIGAME` (active run, no pending) and a save
  captured during the held-results window both reload and finish correctly. A run saved
  while results are held must reload into Results, not strand the player in `MINIGAME`.
- **Drawer state loss on chrome switch:** unmounting the drawer for Playing (T2) drops
  panel-local ephemeral drawer UI state. Acceptable per decision 3. The half-typed
  StarBot draft is **not** panel-local: it is owned by `useCopilotSession` above
  `Screen` and threaded into `ChatTab` as a controlled draft, so a chromeless
  round-trip (Instructions → Playing → Results) preserves it — verified by the
  `Screen.test.tsx` chrome-switch test. Other panel-local state still resets.
- **Autopilot/endgame bot:** anything that plays headlessly must acknowledge results
  (T1.4) or the endgame simulation hangs at the first minigame.
- **Lander 120 s ceiling** vs a designed landing duration is an owner balance call
  surfaced by T6/T7, deliberately not decided here.
- **Threshold-as-param** changes seeded outcomes for tuned saves only; defaults stay 50
  unless the owner approves a change (T7).
