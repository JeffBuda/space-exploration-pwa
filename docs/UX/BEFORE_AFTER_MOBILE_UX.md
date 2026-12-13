# Space Exploration PWA — Mobile UX: Before / After

## Side-by-side current UX vs proposed UI for every user story in the adversarial mobile review

**Source document:** `space-exploration-mobile-ux-review.md` (13 iPhone screenshots,
`IMG_1107.PNG`–`IMG_1119.PNG`, user stories / implementation prompts **UX-01 … UX-10**).

**Verified against:** `main` at `ea842bc` (`feat(ux): WI-02 … (#103)`, on top of
`feat(ux): WI-01 trust & copy sweep (#102)`). "Before" below is the screenshot state from
the review, corrected where current `main` has already moved — see the discrepancy box.

---

## How to read this document

- Each **UX-NN** section answers one user story / AI prompt from the review, in review order.
- **Before** = what the player sees today (screenshot evidence, then current-`main` status).
- **After** = the proposed UI. Wireframes are schematic (390 × 844 iPhone reference), not
  pixel designs; copy in `backticks` is proposed label text, not yet implemented.
- **Verify** = the acceptance check that proves the "after" state. The review's standing
  rule applies throughout: `src/engine` stays the source of truth — no UI-owned timers,
  randomness, energy maths, or duplicate phase logic; presentation only.

### Status legend

| Mark                    | Meaning                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ● Still present         | The finding still reproduces on current `main`.                                                                             |
| ◐ Partially addressed   | WI-01 (#102) / WI-02 (#103) or the current shell already fixed part of it; the rest is still open.                          |
| ○ Not in current `main` | The screenshot surface does not exist in this codebase yet (minigame track). The "after" is a build-to spec, not a restyle. |

> **⚠ Source discrepancies found while verifying (read first)**
>
> 1. **No minigame phase exists in `main`.** `GamePhase` has **13** literals
>    (`src/engine/gameStateMachine.types.ts:26-39`) and no `MINIGAME`, no
>    `MINIGAME_ACKNOWLEDGE_RESULT`, no `ACK_DISCOVERY`. Scanning/landing today are
>    engine-timed cadence clickers (`Accelerate Scan`, `Land / Accelerate Descent`).
>    So UX-04 / UX-06 / UX-08 describe a minigame build that is **not in this repo** —
>    their "before" columns are screenshot-only, and their "after" columns are the
>    contract that build (or its replacement) must meet. The review's "11 vs 12 phases"
>    note is likewise stale: it is 13 now.
> 2. **No `NEXT …` strip exists in `main`.** The nearest equivalent is the read-only
>    help line above the action dock (`src/lib/helpText.ts`). UX-02 is written against
>    that reality.
> 3. **Route verbs already changed.** `Set course` / `Begin Transit` (screenshots) are
>    `Clear` / `Engage warp` in `src/components/drawer/RouteActionDock.tsx` since WI-01.
> 4. **Transit `???` already gone — conditionally.** `StarTravelScreen` renders the
>    From/To info columns only when summaries exist; there is no literal `???` in `src`.
> 5. **`Hold` tab already renamed.** The drawer tab reads `Cargo`
>    (`src/lib/featureFlags.ts:58`); the log badge already announces
>    "N unread alerts" (`DrawerTabTrigger.tsx`). UX-09 is mostly about the HUD chips.

---

## Summary matrix

| ID    | Pri | User story (short)                                          | Status on `main`                                                       | Proposed headline change                                                         |
| ----- | --- | ----------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| UX-01 | P0  | Every control visible/reachable; nothing clipped or covered | ◐ Shell is flow-layout now; expanded-drawer occlusion unproven         | One vertical layout contract + geometry tests at 4 viewports                     |
| UX-02 | P0  | Recommended next action = the primary CTA                   | ◐ Exactly-one-primary dock exists, but only after selecting a body     | Recommendation card whose button _is_ the primary CTA                            |
| UX-03 | P1  | Route planning explains select → commit → cost → risk       | ◐ Verbs renamed (`Engage warp`); cost/risk semantics still unexplained | 3-step planner copy, first-hop vs total cost, plain-language lane risk           |
| UX-04 | P1  | Scan minigame is phone-first and unambiguous                | ○ No minigame in `main`; timed scan today                              | One verb (`Start scan` → `Scan`), visible target/cadence, explained assist       |
| UX-05 | P1  | Transit wait is informative and trustworthy                 | ◐ No `???`; `Go Faster ×N` unit still unexplained                      | Travel-time-remaining + labelled ETA, plain-language speed-up                    |
| UX-06 | P1  | Minigame results explain what changed / what's next         | ○ No minigame results in `main`                                        | Contextual headline, consequence line, ack button = next action                  |
| UX-07 | P1  | Mining cycle, yield and acceleration explained              | ● `0 EN/m (Mining)`, `units held`, unexplained badges still live       | "Mining Cadmium · next extraction in 0:42 · In cargo: 3"                         |
| UX-08 | P2  | Discovery connects to a follow-up decision                  | ○ No discovery modal in `main`                                         | Codex progress labelled, `Keep mining here` vs `Follow next lead` differentiated |
| UX-09 | P2  | HUD / nav / badges understandable without lore              | ◐ `Cargo` + spoken badge fixed; HUD chips still bare                   | Labelled chips (`Credits`, `Energy`, `Codex 4 of 118`), accessible names         |
| UX-10 | P2  | Journey locked by automated UX contracts                    | ◐ Geometry/a11y specs exist; no end-to-end journey contract            | Deterministic scan→mine→warp journey in engine + RTL + Playwright layers         |

**Suggested build order:** UX-01 → UX-02 → UX-03 → UX-04 → UX-05 → UX-06 → UX-07 → UX-08 →
UX-09 → UX-10 (the review's order; unchanged).

---

## UX-01 — Usable iPhone viewport; nothing occluded

**Priority:** P0 · **Status:** ◐ · **Evidence:** `IMG_1108`, `IMG_1110`, `IMG_1114`

**User story:** _As a player on an iPhone, I can see and reach every important control and
decision detail without the app shell scrolling underneath fixed chrome or controls covering
one another._

```text
BEFORE (screenshots)                         AFTER (proposed contract)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ HUD                          │             │ HUD  (safe-area top)         │
├──────────────────────────────┤             ├──────────────────────────────┤
│ tabs / map controls          │             │ ┌────────────────────────┐   │
│ ┌────────────────────────┐   │             │ │ scrollable content     │   │
│ │ map                    │   │             │ │ (map / summary scrolls │   │
│ │   node labels collide  │   │             │ │  HERE, affordance shown)│   │
│ └────────────────────────┘   │             │ └────────────────────────┘   │
│ ┌────────────────────────┐   │             │ Route summary — FULLY      │
│ │ route summary  ──cut── │───┼─ ✂ behind   │ visible above the dock       │
│ └────────────────────────┘   │   action row├──────────────────────────────┤
│ [Set course] [Begin Transit] │             │ Help line                    │
├──────────────────────────────┤             │ [Clear]        [Engage warp] │
│ bottom nav                   │             ├──────────────────────────────┤
└──────────────────────────────┘             │ bottom nav (+ home indicator)│
  page scrolls under fixed                   └──────────────────────────────┘
  chrome; summary unreadable                   shell never page-scrolls
```

| Before — current UX                                                                                                                        | After — proposed UI                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route summary card visibly **cut off by the fixed bottom action row** (`IMG_1108/1110/1114`).                                              | One vertical contract: safe-area HUD → flexible content → help + phase dock → bottom nav. The summary sits **fully above** the dock, never under it. |
| Header, tab rows, map viewport, summary, action row and bottom nav all compete for phone height; no declared owner of the available space. | The **inner region scrolls deliberately** (map sheet / summary list) with a visible scrollbar; the shell itself never gains page-level scroll.       |
| Bottom nav / action rail vs iOS safe area handled ad hoc per screen.                                                                       | Safe-area insets applied once, in the shell (`--sat`/`--sab`), not per-screen pixel offsets.                                                         |
| Shrinking text/controls is the tempting (wrong) fix.                                                                                       | Space is **reallocated or collapsed** (secondary controls), never shrunk below the WI-02 type floor / 44 px targets.                                 |

**Already true on `main` (keep, then prove):** `Screen` is a flex column
(`h-dvh`, `overflow-hidden`); `ScreenMain` is the single scroll region
(`flex-1 min-h-0 overflow-y-auto`); the dock is **in flow** above a spacer that reserves
the collapsed tab-bar height (`ScreenParts.tsx`); `NavTab` already scrolls its map area
above a pinned `RouteActionDock`. What is missing is the **proof** for the expanded
(fullscreen) drawer at short heights — exactly the screenshot case.

**Verify:** geometry tests (hub, spaceport, transit, minigame prompt/result, mining, map
sheet) at 320×568, 375×667, 390×844, 430×932 asserting no primary action, route warning or
cost summary is clipped/covered; shell has no accidental page scroll; internal sheet scroll
still works. No game-rule changes.

---

## UX-02 — Recommended next action and primary CTA agree

**Priority:** P0 · **Status:** ◐ · **Evidence:** `IMG_1107`, `IMG_1111`, `IMG_1113`, `IMG_1115`, `IMG_1118`, `IMG_1119`

**User story:** _As a player returning to the game, I can tell what the best next action is
and start it directly; optional navigation does not masquerade as the required objective._

```text
BEFORE (IMG_1107)                            AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ NEXT  Scan Sol b      (strip │             │ ★ NEXT — Scan Sol b          │
│  recommends scanning)        │             │   Unscanned · ~2 min of      │
├──────────────────────────────┤             │   scans unlocks its elements │
│  orbit view …                │   ──▶       ├──────────────────────────────┤
│                              │             │  orbit view …                │
├──────────────────────────────┤             │                              │
│ [Open Star Chart]            │             ├──────────────────────────────┤
│ [Continue Route → Joule] ◀───┼─ dominant   │ [Open Star Chart] (secondary)│
│        cyan, unrelated CTA   │   cyan      │ [Scan Sol b]  ◀── SAME verb, │
└──────────────────────────────┘             │        primary, cost shown   │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                                                                                                   | After — proposed UI                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT Scan Sol b` strip recommends a scan while **`Continue Route → Joule`** gets the dominant cyan treatment — the player can skip the objective without knowing if that's intended. | Recommendation, explanation and CTA are **one decision**: title + why + target + the valid action for the current phase. If the recommendation is a scan, scanning is the primary button; `Continue Route` drops to secondary (with destination + energy cost still shown). |
| The `NEXT` strip stays up across phases; unclear whether it's status, advice, or a tappable control.                                                                                  | The strip is either **styling-only status** or a **real operable control** (keyboard + screen-reader reachable, dispatches the existing action) — never an ambiguous grey bar.                                                                                              |
| Spaceport: scan-vs-warp alternatives exist but the screen doesn't say which advances the recommendation.                                                                              | `Undock to System Orbit` is explained as the required step before scanning; choosing the plotted route is labelled a distinct travel choice.                                                                                                                                |
| Help line, strip and dock can each tell a different story.                                                                                                                            | Only actions **valid in the current `GamePhase`** render as suggestions; disabled reasons come from the read model, not component guesses.                                                                                                                                  |

**Already true on `main` (keep, then align):** `StarSystemActionDock` already enforces
**exactly one primary CTA** with priority _Scan/Go to body > Continue Route > Open Star
Chart_ (`pickDockButtons`) — but only **once a body is selected**, and the help line
(`helpText.ts`) still says "Tap a body, then Scan it… Continue Route to depart" as two
competing sentences. The gap is a recommendation that exists **before** selection and
matches the dock's primary.

**Verify:** phase-by-phase matrix over the real 13-phase union — every displayed primary
action is valid from that state; a regression test proves a recommended scan never
visually competes with an unrelated warp CTA. No reducer/recommendation-scoring changes;
smallest read-model extension only if the current one can't express the pair.

---

## UX-03 — Route planning explains selection, commitment, cost and risk

**Priority:** P1 · **Status:** ◐ · **Evidence:** `IMG_1108`, `IMG_1110`, `IMG_1114`

**User story:** _As a player planning a warp, I understand the route I selected, what
`Set course` means, what `Begin Transit` will do, how much energy is needed now, and what
an unexplored or dangerous lane means._

```text
BEFORE                                       AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ map: labels collide          │             │ map: decluttered labels      │
│  Sol b · 12LY · Joule · 3    │             │  (current ● / destination ◎) │
│ ┌────────────────────────┐   │             │ ┌────────────────────────┐   │
│ │ Route  7 EN   ⚠ 1 unexplored│  ← number   │ │ 1  Sol → 2  Joule      │   │
│ └────────────────────────┘   │   reads as  │ │ First hop: 7 EN now ·  │   │
│ [Set course] [Clear]         │   total     │ │ 14 EN all legs (est.)  │   │
│ [Begin Transit]              │             │ │ ⚠ 1 uncharted lane:    │   │
└──────────────────────────────┘             │ │   pirates unknown      │   │
  select vs save vs depart = ???             ├──────────────────────────────┤
                                             │ [Clear]      [Engage warp]   │
                                             │ Step 2 of 2 — departs on     │
                                             │ leg 1, charges 7 EN          │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                                                   | After — proposed UI                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Set course`, `Clear`, `Begin Transit` appear in combinations that don't explain themselves: plan, save, depart are undifferentiated. | The route reads as an explicit sequence — **select stops → set/save course → begin transit** — with labels matching the real actions (`PLOT_ROUTE_NODE` / `SAVE_ROUTE_SLOT` / `ENGAGE_WARP`, whatever the current wiring actually does — inspect before renaming). |
| `7 EN` can be mistaken for the whole route cost, but the engine charges **one hop at a time**, first leg at departure.                | Immediate **first-hop cost** labelled as such ("7 EN now"); any total-route figure labelled an estimate — never a guessed total presented as authoritative.                                                                                                        |
| `1 unexplored lane` is a yellow badge with no consequence attached.                                                                   | Each lane status gets one plain sentence: safe / known-clear / **uncharted — pirate risk unknown** / known pirate lane. A warning says what is unknown, not just its colour.                                                                                       |
| `Begin Transit` disabled with no reason on screen.                                                                                    | Disabled reason from the existing guards: no route / invalid connection / insufficient energy — echoing the read model (incl. the WI-01 `formatEnergyNeeded` shortfall line already in `RouteActionDock`).                                                         |
| Star names, port labels, hop numbers and LY labels collide; current node and destination not clearly distinct.                        | Label priority/decluttering at common zooms; current location vs destination visually distinct and persistent under pan/zoom.                                                                                                                                      |

**Already true on `main`:** verbs are `Clear` / `Engage warp` (WI-01) with a one-primary
rule and an insufficient-energy hint (`RouteActionDock.tsx`); the itinerary lists per-leg
`LY · EN · duration` (`RouteTab.tsx`). Still missing: consequence copy for lane risk,
first-hop-vs-total labelling, and label decluttering proof.

**Verify:** component tests for empty / one-hop / multi-hop / unaffordable / safe /
unexplored / pirate-lane routes; label non-overlap at mobile zooms; UI test drives the real
sequence select → set/save → engage → `IN_TRANSIT`. Route graph, fog-of-war, pirate odds
and first-hop charging unchanged.

---

## UX-04 — Scan minigame is phone-first

**Priority:** P1 · **Status:** ○ (no minigame in `main`) · **Evidence:** `IMG_1115`, `IMG_1116`

**User story:** _As a phone player, I know exactly how to start and perform the scan, can
see my progress, and can choose the optional assist without guessing what it costs or does._

```text
BEFORE (IMG_1115)                            AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ "Tap Scan" (copy)            │             │ Scan Sol b                   │
│  …but the button says Play   │             │ Need 5 counted scans in 20s  │
│ "Space / Enter" (keyboard!)  │             │ Tap Scan — wait for the ring │← one verb
├──────────────────────────────┤             │ ┌────────────────────────┐   │
│        (sparse playfield)    │             │ │ ▓▓▓▓░░  3 / 5 counted  │   │
│        [    Play    ]        │             │ └────────────────────────┘   │
│ [Flip a Quark (50+ in focus)]│  ← ???      │ Too early — not counted      │
└──────────────────────────────┘             │ [     Scan     ] (large)     │
                                             │ Assist: Flip a Quark — …     │
                                             │ (real cost/effect, verified) │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                           | After — proposed UI                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy says **"Tap Scan"**, primary button says **`Play`** — two verbs for one action.                          | One verb end-to-end: `Start scan` to begin, `Scan` as the in-play target. Instructions and control always use the same word.                                                                |
| Keyboard instructions (`Space`/`Enter`) are the dominant guidance on a touch-first phone.                     | Touch is the primary instruction; keyboard remains a supported alternative, not the headline.                                                                                               |
| No visible target: required counted scans, time window and pacing rule aren't previewed; playfield is sparse. | Objective visible before **and** during play — required count, time window, counted-so-far, minimum pacing — all from engine-provided values, never thresholds duplicated in the component. |
| A too-early/uncounted tap fails silently; the player assumes the input broke.                                 | Immediate feedback: "Too early — not counted" (or the real equivalent), so rhythm can be corrected.                                                                                         |
| `Flip a Quark (50+ in focus)` is unexplained: currency? odds? cost? eligibility?                              | Assist explained with its **actual** mechanic, eligibility and consequence — verified against the binding before any copy is written.                                                       |

**Context for `main`:** today scanning is a timed engine scan accelerated by the cadence
clicker (`Accelerate Scan`, `OrbitingScreen.tsx`) — there is no tap-count judge, no input
log, no assist. If the minigame track lands, this screen is its contract; if it doesn't,
the same one-verb / visible-progress rules apply to the timed scan's start affordance
(`Scan <body>` in the dock — already one verb, keep it).

**Verify:** tests for start / counted tap / too-early tap / window expiry / success /
failure / assist; consistent verb in initial and active states; ≥44 px target; VoiceOver
announces progress and outcome. Difficulty, counts, cooldowns and seeded replay untouched.

---

## UX-05 — Transit waiting is a trustworthy check-in

**Priority:** P1 · **Status:** ◐ · **Evidence:** `IMG_1112`

**User story:** _As a player in transit, I understand how long remains, when I will arrive,
what energy has been spent, and whether tapping to accelerate is optional and what it
changes._

```text
BEFORE (IMG_1112)                            AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ Sol ──── 12 EN ──── Joule    │             │ Sol ──▶ Joule · leg 1 of 2   │
│ ┌────────────────────────┐   │             │ ┌────────────────────────┐   │
│ │ Joule Details    ???   │   │  placeholder│ │ ▓▓▓▓▓░░░ 68%           │   │
│ └────────────────────────┘   │             │ └────────────────────────┘   │
│        04:12 remaining       │             │ 04:12 travel time remaining  │
│        arrives 14:32         │  unlabelled │ Arrives ~14:32 local (est.)  │
│ [Tap to go faster  ×1]       │  ×1 = what? │ [Go Faster +15s per tap]     │
│                              │             │ Optional — waiting finishes  │
└──────────────────────────────┘             │ the hop either way · 12 EN   │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                           | After — proposed UI                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Joule Details ???` — literal placeholder makes the idle screen feel unfinished.                              | No placeholder, ever: real destination/context from the read model, or the card is omitted.                                                        |
| Countdown and arrival clock shown together, unlabelled — travel time vs wall-clock arrival indistinguishable. | `04:12 travel time remaining` vs `Arrives ~14:32 local time (estimated)` — estimate caveated for backgrounding/suspension.                         |
| `Tap to go faster ×1` — `×1` could mean 1 s, 1 tap, or a 1× rate; cost (if any) unstated.                     | Plain language derived from the real `TIME_SKIP_CLICK` behaviour: what one tap adds, that it's **optional**, and any real cost — no invented cost. |
| Wait screen is dead space between departures.                                                                 | Short check-in value: current leg, destination, progress, remaining stops — only metrics that inform a decision.                                   |

**Already true on `main`:** no `???` anywhere; From/To summaries render only when data
exists (`StarTravelScreen.tsx:93`); progress is a real `ProgressMeter`; `Emergency drop…`
now confirms with its real consequence (WI-01). Still open: `Go Faster ×{secondsPerTap}`
(unit unstated), no labelled ETA, and older saves without `totalSeconds` must still read
sane (progress 0% fallback exists in `computeWarpProgress`).

**Verify:** tests for initial / mid-hop / nearly-arrived / final leg / multi-leg /
missing-`totalSeconds` / after time-skip; displayed countdown+progress agree with reducer
after `TICK` and `TIME_SKIP_CLICK`; offline catch-up leaves no stale ETA. No component
timers; transit/energy/offline semantics unchanged.

---

## UX-06 — Minigame results explain what changed and what's next

**Priority:** P1 · **Status:** ○ (no minigame results in `main`) · **Evidence:** `IMG_1116`, `IMG_1117`

**User story:** _As a player finishing a scan or landing challenge, I understand the
outcome, the game-state consequence, and the next valid action before I acknowledge the
result._

```text
BEFORE (IMG_1116 / IMG_1117)                 AFTER (proposed — scan shown)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│                              │             │ Scan complete                │
│         You won              │  generic    │ Sol b is fully scanned.      │
│   100% resolution            │  headline,  │ New: Cd, Zn minable here.    │
│                              │  no state   │ ┌────────────────────────┐   │
│         [   OK   ]           │  consequence│ │ Resolution 100% · 5/5  │   │
│                              │             │ └────────────────────────┘   │
│   (mostly empty screen)      │             │ [ Continue to orbit ] ◀──    │
│                              │             │   names the actual next phase│
└──────────────────────────────┘             └──────────────────────────────┘
```

| Before — current UX                                                                                                     | After — proposed UI                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both minigames use generic **`You won`** + **`OK`**; scan (100% resolution) and landing (speed/drift) read identically. | Contextual headline from the real outcome: `Scan complete` / `Landing successful` (and an equally clear, non-shaming failure headline) — only where they match the registered win/loss effect. |
| Metrics float free of the state machine: player can't tell what is now possible.                                        | Metrics **translated into consequence**: body now scanned / ship now on surface (or back in orbit), per the actual `onWin`/`onLose` effect.                                                    |
| Most of the screen is empty; `OK` promises nothing in particular.                                                       | Ack button names the next action (`Continue to orbit`, `Start mining`, …) — derived from the actual destination phase, never a label the reducer won't honour.                                 |
| Risk: a stale `NEXT Scan …` survives after the body is scanned.                                                         | After ack, the recommendation recomputes from the resulting state; consequence applied **exactly once**, only on ack.                                                                          |

**Context for `main`:** there is no pending-result contract today — scan/landing complete
via engine ticks and the dock simply swaps `Accelerate Scan` → `Land`. If minigames land,
the pending-until-ack boundary (`MINIGAME_ACKNOWLEDGE_RESULT`) is the invariant this UI
must respect: no reward, phase change, or `onWin` from render or local state.

**Verify:** success / failure / abandon / assist for scan and landing; nothing applied
before ack, applied once after; post-ack screen + next-action match the real destination
phase and selected body. Judging and seeded replay untouched.

---

## UX-07 — Mining cycle, yield and acceleration explained

**Priority:** P1 · **Status:** ● · **Evidence:** `IMG_1118`

**User story:** _As a player on a planet or moon, I understand what element is being mined,
how long until the next extraction, how much I have collected, and what leaving or
accelerating will do._

```text
BEFORE (IMG_1118)                            AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ Sol b  [0 units held]        │             │ Mining Cadmium — Sol b       │
│        [0 EN/m (Mining)]     │  three       │ ┌────────────────────────┐   │
│ ┌────────────────────────┐   │  unexplained│ │ Next extraction in 0:42│   │
│ │ Extraction Cycle  ▓░   │   │  numbers    │ │ ▓▓▓▓▓▓░░░░ 62%         │   │
│ └────────────────────────┘   │             │ └────────────────────────┘   │
│ Element to Mine              │             │ In cargo: 3 Cd               │
│ [Cd Cadmium]  [rare] [5m]    │  5m = ?     │ Solar regen paused while     │
│ [Take Off] [Tap to accel. ×1]│             │ mining (0 EN/min)            │
└──────────────────────────────┘             │ [Take Off] [Tap to accel.]   │
                                             │ Accelerating advances the    │
                                             │ cycle only — no energy cost  │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                                                    | After — proposed UI                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0 units held`, `0 EN/m (Mining)`, cycle timer and element badges (`New` / `rare` / `5m`) appear together with no stated relationship. | One glanceable sentence chain: **what** (`Mining Cadmium`), **when** (next extraction in 0:42, with accessible progress text), **how much** (`In cargo: 3 Cd`).                                   |
| Is extraction even active? When will cargo change? Guessing required.                                                                  | Active state explicit; "in cargo" wording if that's the real cargo state; newly-acquired amount shown after a cycle when the engine exposes it.                                                   |
| `0 EN/m (Mining)` and `5m` undefined — per-minute energy? rarity tier? timing?                                                         | Precise units/definitions verified against `mining.ts` **before** relabelling — the review forbids guessing whether these are regen rates or tier labels.                                         |
| `Tap to accelerate ×1` vs waiting vs leaving: trade-offs unstated.                                                                     | Accelerate explained from `TIME_SKIP_CLICK` reality (advances game time; cost only if one truly exists); `Take Off` states its real consequence (ends surface activity; probe loss only if real). |

**Still live on `main`:** `MiningScreen.tsx:47-52` renders `{held} units held` and a literal
`0 EN/m (Mining)` badge; `MiningCycle` shows a bare % meter; rarity/duration badges are
unexplained. WI-01 already renamed the CTA to `Tap to accelerate`; WI-02 lifted the type
floor — the semantics are the remaining gap.

**Verify:** tests for no-element / selected / mid-cycle / cycle-complete / cargo increment /
discovery / accelerated / take-off; timer+cargo always from authoritative state (never a
local interval) at 390×844 and 320×568. Cadence, rarity, yield and energy rules unchanged.

---

## UX-08 — Discovery reward connects to a follow-up decision

**Priority:** P2 · **Status:** ○ (no discovery modal in `main`) · **Evidence:** `IMG_1119`

**User story:** _When I discover an element, I can celebrate the discovery, understand my
Codex progress, and choose between continuing to mine here or following the next useful
lead._

```text
BEFORE (IMG_1119)                            AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│        [  Cd  ]              │  strong     │        [  Cd  ]  Cadmium     │
│        Cadmium · 48          │  reveal ✓   │  Discovered mining Sol b ·   │
│        Codex 4 / 118         │  (bare       │  +3 in cargo                 │
│                              │   fraction) │  Codex: 4 of 118 elements    │
│ [   Keep mining   ] ◀── dominant           │  discovered                  │
│ Next hint: Zn at Sol · 14 EN │  competing  │ ┌────────────────────────┐   │
│                              │  hint       │ │ More Cd on Sol b —     │   │
└──────────────────────────────┘             │ │ staying finishes faster│   │
                                             │ └────────────────────────┘   │
                                             │ [Keep mining here] ◀ primary │
                                             │ [Follow lead: Zn, Keplar ·   │
                                             │  14 EN warp] (secondary)     │
                                             └──────────────────────────────┘
```

| Before — current UX                                                                                            | After — proposed UI                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reveal is strong (symbol, atomic number, `Codex 4/118` ✓) but the fraction has no label.                       | Keep the reveal; add the accessible/contextual label: `Elements discovered — 4 of 118`.                                                                                                            |
| `Keep mining` dominates while `Next hint: Zn at Sol · 14 EN` competes unexplained — stay or go is a coin flip. | Two differentiated choices: **`Keep mining here`** (with the real reason, if the body has more targets) vs **`Follow next lead`** (destination + travel prerequisite, energy from the read model). |
| Source/quantity absent — possibly available, possibly invented if guessed.                                     | Discovery source (mining/market) and quantity shown **only if authoritatively available** (`DiscoveryRecord`/`lastDiscovery`); never synthesised.                                                  |
| Dismissing must not double-ack or strand stale copy.                                                           | Exact ack flow preserved; post-dismiss next action recomputed from updated state.                                                                                                                  |

**Context for `main`:** discoveries today surface only as the HUD codex counter
(`discoveredElementIds.length / TOTAL_CODEX_ELEMENTS`, `hudStats.ts:111`) — there is no
discovery modal, no `ACK_DISCOVERY`, no next-element hint read model. This section is the
spec for building one, not a restyle.

**Verify:** mining discovery / market discovery / missing quantity / hint in-system /
hint in another system / no hint; primary choice driven by real progression data, never
hard-coded to the current body. Award rules and Codex victory conditions unchanged.

---

## UX-09 — HUD, bottom navigation and badges need no lore

**Priority:** P2 · **Status:** ◐ · **Evidence:** all screenshots, esp. `IMG_1107`, `IMG_1111`, `IMG_1112`, `IMG_1118`, `IMG_1119`

**User story:** _As a new or returning player, I can interpret my core resources and
navigate to the major game areas without needing to remember unexplained abbreviations or
icon meanings._

```text
BEFORE (HUD as screenshot/StatusBar)         AFTER (proposed)
┌──────────────────────────────┐             ┌──────────────────────────────┐
│ Sol                          │             │ Sol                          │
│ [10000] CR   [100/100] EN    │  labels tiny│ Credits 10,000 CR            │
│ [+1.0 EN/m]  [3/118]         │  or absent; │ Energy 100/100 EN            │
│                              │  3/118 = ?  │ Codex 4 of 118 · +1.0 EN/min │
├──────────────────────────────┤             ├──────────────────────────────┤
│ Nav  Hold  Comms④  …         │  Hold? 4?  │ Nav  Cargo  Log  StarBot     │
│                              │             │ (badge: "4 unread alerts")   │
└──────────────────────────────┘             └──────────────────────────────┘
```

| Before — current UX                                                                              | After — proposed UI                                                                                                                                           |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compact `100 CR`, `100/100`, `3/118` with limited visible labels — value known, meaning assumed. | Credits / energy / Codex understandable via visible labels **or** accessible names + concise first-use explanation, without growing HUD height.               |
| Bottom-nav `Hold` may read less clearly than `Cargo` to a newcomer.                              | **Already `Cargo` on `main`** — keep; rename only with route/analytics/test checks if evidence demands it.                                                    |
| Port badges (`115 for Codex`, `7 new`) and Comms `4` lack units/context.                         | Badges carry context: counts vs prices vs unread vs available discoveries; `4` announced as `4 unread alerts` (**already true** for the Log badge on `main`). |
| Icon-only controls and selected-tab state inconsistently exposed.                                | Every icon-only control has an accessible name; selected nav state exposed to VoiceOver; arrival/discovery/contract-expiry/result changes announced.          |

**Already true on `main`:** `Cargo` tab label; spoken unread badge; HUD tooltips
(`HUD_TIPS`, WI-era #93); WI-02 type floor + colour-role badges. Still open: bare HUD
chips (`HudChips.tsx` credits/energy, codex counter unexplained at a glance) and the
`0 EN/m (Mining)` regen label shared with UX-07.

**Verify:** axe-core a11y tests on the shell + affected stories; badge-label and
selected-nav semantics tests; 320 px width and large-text settings without collision or
clipping. Resource values, badge rules and destinations unchanged.

---

## UX-10 — Lock the journey with automated UX contracts

**Priority:** P2 · **Status:** ◐ · **Evidence:** full `IMG_1107`–`IMG_1119` set

**User story:** _As the maintainer, I can change the interface without silently breaking the
player's understanding of the state-machine journey, mobile geometry, or the relationship
between a recommendation and its available action._

| Before — current UX                                                                                                                                                                                                                                                                                                                                | After — proposed UI (test contract)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each UX-01…09 fix is proven (if at all) by its own screenshots/tests; nothing stops a later refactor reintroducing a covered route summary or a mismatched CTA. Geometry specs exist for fragments (`tests/e2e/layout-audit.spec.ts`, type-floor spec), a11y spec exists — but no single deterministic journey ties them to the real reducer path. | One deterministic journey through the **real reducer actions**, layered by cost: engine tests for transitions, RTL tests for labels/state, Playwright/WebKit only for cross-screen geometry. Steps: ① install → hub ② select body, start scan ③ deterministic scan log, ack result ④ land (only when scanned), ack ⑤ `LANDED_MINING`: select element, advance time, cargo/discovery update ⑥ ack discovery, next action current ⑦ take off, plan valid route ⑧ engage warp, progress transit, arrive in real destination phase ⑨ background/offline catch-up case ⑩ one failure/assist path (not all-success). |
| "Looks fine on my phone" is the regression suite.                                                                                                                                                                                                                                                                                                  | Assertions fail loudly: primary action visible, route summary uncovered, no shell page-scroll, no clipped text at 320×568 / 390×844 / 430×932; every primary action valid for its phase; transitions refresh the recommendation.                                                                                                                                                                                                                                                                                                                                                                               |
| Arbitrary waits simulate time in browser tests (slow, flaky).                                                                                                                                                                                                                                                                                      | Seeds and minigame logs deterministic; time advanced by dispatched `TICK`/`TIME_SKIP_CLICK`, never sleeps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Engine defects get silently "fixed" inside UX PRs.                                                                                                                                                                                                                                                                                                 | Journey PR changes **no engine behaviour**; defects found are reported separately. Screenshot snapshots stay supplemental — geometry + semantic assertions are the signal.                                                                                                                                                                                                                                                                                                                                                                                                                                     |

**Already true on `main`:** the testing pyramid this builds on (engine unit/fuzz,
component geometry + a11y specs, Playwright/WebKit journeys, `seedGameRun` helper) and the
WI-02 source-scan guards. Missing: the single cross-screen contract above and the
recommendation-consistency assertion. Note the journey's minigame steps (③④⑥⑩) can only
be written in screenshot form once a minigame track exists in `main` — until then the
timed-scan equivalent (accelerate → scanned → dock swaps to `Land`) is the honest
placeholder, and should be labelled as such in the test.

**Verify:** journey green in WebKit at the phone reference viewport; deliberately covering
the route summary with the dock (or mismatching recommendation vs primary CTA) turns a
test red; PR carries a short report (scenarios, viewports, assertions, untested paths).

---

## Cross-cutting rules (from the review, applied above)

1. **Engine-first.** Every "after" above is presentation over existing actions/read models
   (`TICK`, `TIME_SKIP_CLICK`, `ENGAGE_WARP`, …). No new `GameAction` or `GamePhase` is
   created to simplify layout; a missing fact gets the smallest read-model addition,
   tested independently.
2. **One primary action per screen**, and it must be the recommended one (UX-02) — the
   elemental `ActionButton` hierarchy (`default` vs `secondary`/`outline`/`ghost`) is the
   only emphasis mechanism; no bespoke Tailwind emphasis.
3. **Labels state cost and consequence** in player units: first-hop now vs route estimate
   (UX-03), seconds-per-tap actually added (UX-05), what ack does next (UX-06).
4. **No placeholders, no silent failures:** missing data omits the card (UX-05); uncounted
   taps say so (UX-04); disabled CTAs carry their guard's reason (UX-03).
5. **Determinism preserved:** seeded minigame replay, pending-result ack semantics, save
   compatibility, and the 13-phase union as-is — the review's phase-count discrepancy is
   resolved as _documentation drift_, not by inventing a phase.

## Definition of done (whole sequence)

- A new player identifies the recommended next action without arbitrating competing CTAs.
- Warp planning communicates first-hop cost, route state and lane warnings.
- Scan → land → mine works touch-first, with progress and consequence feedback.
- Leave-and-return keeps timers, progress and the next action trustworthy offline.
- Every key screen fits the phone viewport; fixed chrome never hides a decision element.
- Tests assert presentation and action validity; the reducer remains the rules authority.

## Sources

- Attached review: `space-exploration-mobile-ux-review.md` (`IMG_1107`–`IMG_1119`).
- Current shell/HUD: `src/components/layout/Screen.tsx`, `ScreenParts.tsx`,
  `src/components/game/TopHudBar.tsx`, `HudChips.tsx`.
- Current docks/help: `src/components/screens/StarSystemActionDock.tsx`,
  `src/lib/helpText.ts`, `src/components/drawer/RouteActionDock.tsx`, `RouteTab.tsx`.
- Current transit/mining/orbit: `src/components/screens/StarTravelScreen.tsx`,
  `MiningScreen.tsx`, `MiningCycle.tsx`, `OrbitingScreen.tsx`, `LandingScreen.tsx`.
- Phases/types: `src/engine/gameStateMachine.types.ts:26-39`.
- Prior UX work in-repo: `docs/UX/UX_REVIEW.md`, `docs/UX/AI_HANDOFF_IMPLEMENTATION_PLAN.md`,
  WI-01 (#102), WI-02 (#103).
