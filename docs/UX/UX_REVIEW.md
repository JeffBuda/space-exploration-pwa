# Space Explorer — UX Review (Mobile PWA + Desktop)

|              |                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Date**     | 2026-12-08                                                                                                                                         |
| **Build**    | branch `t3/ux-review-mobile-desktop` @ `0d36a8b`, production build served by `vite preview`                                                        |
| **Viewport** | Mobile **390×844 @2x** (iPhone 14 profile) · Tablet 820×1180 · Desktop **1440×900** and **1280×720**                                               |
| **Brief**    | Mobile / iOS PWA first · players check in for 1–3 minutes · **evolve** the current dark-cyan mission-control look · new mechanics are on the table |
| **Status**   | Review only. No `src/` files were changed. Prototypes are static HTML renders (see [Appendix D](#appendix-d--files-and-reproduction)).             |

> **Post-review corrections (read first).** This report is kept as originally written. A later pass over the codebase found places where it is wrong or overstated. The implementation plan in [`AI_HANDOFF_IMPLEMENTATION_PLAN.md`](AI_HANDOFF_IMPLEMENTATION_PLAN.md) supersedes this report wherever the two disagree. The corrections:
>
> 1. **A13 "Credit sinks (ship upgrades …)" is out of scope.** The repo's hard exclusions forbid ship upgrades (engine / hull / shield / weapon / scanner / cargo), alien relics, synthetic alloys, Dark Matter, overflow reserve energy and consumable time-skip chips, and the cargo hold is deliberately unlimited. Do not build it. Use credit sinks that fit the rules, such as probe tiers, contract deposits and Codex-set bonuses.
> 2. **A5 `summarizeAway(before, after)` already exists in spirit.** `resolveOfflineProgression` in `src/engine/offlineProgression.ts` returns an `OfflineSummary` (mined, arrivedAt, transitRemainingSeconds, energyRecharged, codexVictory, expiredContracts). Extend that type; do not add a second diff function.
> 3. **A12 `playTimeSeconds` is unnecessary.** `GameState.elapsedSeconds` is already the persisted game clock.
> 4. **Formatters and tokens partly exist.** `formatCredits`, `formatDuration` and `formatRemainingTime` live in `src/lib/game.ts`, `formatHudNumber` in `src/lib/hudFormat.ts`, and `--color-success|warning|danger` (+ `-bg`, `-border`) and `--color-rarity-*` tokens are already in `src/index.css`. What is missing is a `formatEnergy` (a float-safe whole-EN string) and applying the tokens consistently.
> 5. **The `aria-valid-attr-value` finding is a known Radix tab-ID artefact.** `tests/e2e/accessibility-app.spec.ts` disables that rule on purpose (Radix generates `aria-controls` IDs containing colons). Treat it as low priority; the real accessibility gaps are `scrollable-region-focusable` and `color-contrast`.
> 6. **The `AlertTriangle` defect is in a story, not in the `ModalSheet` component.** `src/stories/00-Elemental-UI/ModalSheet.stories.tsx` contains the literal text `AlertTriangle`.
> 7. **The solver is test-only today, and is being moved.** The "shared selector" claims (A3, A9) originally implied extracting the bot's target-selection into `src/engine`. A parallel workstream is instead moving the solver into `playkit/autopilot` (production code cannot import tests) and amending `CLAUDE.md` from "the bot plays using only the engine" to "engine + playkit". The Next strip and the advisor should build on that module (see the handoff plan, WI-04); do not extract from the test file.
> 8. **Images are committed in this folder** because the requester asked for it, overriding the usual `CLAUDE.md` rule that screenshots are attached to PRs instead.

---

## 1. Executive summary

**The foundations are good; the experience around the core loop is thin.** The shell is a properly configured iOS PWA (safe-area, standalone meta, install gate that explains Safari's storage purge), the design system is coherent (dark navy, one cyan accent, elemental components), tap targets honour a 44 px minimum, and nothing overflows horizontally in any of the 22 game states I captured. The engine is deep and well-tested: a headless bot can win in about 27 game-hours.

What the player feels, though, is a **tool panel, not a voyage**:

1. **The game never tells you what to do next.** The solver's whole strategy is "go where the most undiscovered-element hints per energy are", but the UI has no equivalent of that sentence. A 1–3 minute check-in starts with the player re-deriving the plan from a map of identical dotted circles.
2. **The reward is invisible.** Discovering an element _is_ the game's win condition, yet mining a brand-new element looks exactly like mining a common one. The periodic table (the scoreboard) is rendered at 9 px in a tab called "Goals".
3. **Waiting is the main state, and it is empty.** The headless run needs ~27 game-hours; players will spend most of their time in warp, mining cycles and away from the app. The warp screen is one monospaced number; the "welcome back" modal is two lines.
4. **Danger is hidden, then punishing.** Pirate lanes are a seeded, deterministic property of the lane (_the first hop through one is always ambushed_), but nothing on the Star Chart shows them. The ambush screen doesn't say what you stand to lose.
5. **Legibility.** **71 %** of text nodes on mobile (64 % on desktop) render at ≤ 11 px; labels go down to 7–9 px. A raw float (`Need 6.976113333333341 EN`) and a `−0 EN` loss line leak through.
6. **Navigation carries developer chrome.** Seven drawer tabs including **Game** and **Debug**; the map (the most 4X thing about the game) is a 35 %-height strip under a drawer header.
7. **Desktop is the phone UI in a 40 % pane.** At ≥ 1280 px the deck adds a persistent map, but the right pane still renders phone layouts (select box, tiny chips), contracts appear twice, and between 431 px and 1279 px (iPad landscape, small laptops) you get a centred phone column with dead space.

**The plan** (details in §6–§10) is ordered by _impact per effort for a 1–3-minute mobile check-in_:

| #   | Mobile (Plan A)                                                                                       | Size | Engine?                       |
| --- | ----------------------------------------------------------------------------------------------------- | ---- | ----------------------------- |
| A1  | Polish & trust sweep (floats, `−0`, naming, truncation, confirms, a11y)                               | S    | no                            |
| A2  | Type floor 12 px, number formatting, semantic colour tokens                                           | S–M  | no                            |
| A3  | Stable HUD + **Next objective** strip + 5-tab IA                                                      | M    | selector (pure)               |
| A4  | **Discovery moment** (reveal card, Codex progress)                                                    | M    | `lastDiscovery` event         |
| A5  | **Waiting & return**: warp/mining ring, while-you-wait, away report                                   | M    | away-report diff              |
| A6  | Market redesign (search, filters, ★ Codex flag, bottom-sheet trade)                                   | M    | no                            |
| A7  | **Map-first Star Chart** + risk lens + pirate stakes + loss teaching                                  | L    | `knownPirateEdgeIds` in state |
| A8  | Spaceport as a hub (tiles, probes collapsed)                                                          | S–M  | no                            |
| A9  | **Codex advisor** ("Where next?")                                                                     | M    | selector shared with bot      |
| A10 | Job board v2 (reward per energy, feasibility, active tray)                                            | M    | no                            |
| A11 | First-launch **mission brief**                                                                        | S    | no                            |
| A12 | Victory as a trophy + safe replay                                                                     | S–M  | run stats counters            |
| A13 | Later: autopilot / action queue, push alerts, Codex set bonuses (not ship upgrades — see corrections) | L    | yes                           |

Desktop (Plan B): fix 1280×720 and legibility first (B1), then **Command Deck v2** (B2), market table (B3), job-board decision table (B4), keyboard + hover (B5), tablet range (B6).

![Overview of the current mobile screens](img/overview-mobile-before.png)

---

## 2. Method and coverage

| What                        | How                                                                                                                                                                                                                                                        | Volume                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Storybook sweep**         | Every story rendered via the iframe at 390×844@2x and 1440×900, plus interaction steps for the interactive ones (stepper, cadence tapper, menus, map zoom).                                                                                                | **155 stories × 2 viewports = 310 captures**; 8 interaction errors (4 per viewport, Appendix C)                 |
| **Seeded game states**      | 22 states built with the real reducer and loaded via the repo's `seedGameRun` helper (fresh/mid-game/at port/market/job board with contracts/transit/pirate ambush/pirate loss/mining a rare/unsafe recovery/victory/low energy/welcome-back/drawer tabs). | 22 × 4 viewports = **86 captures** (the Nav-tab state is skipped on desktop, where the map is always on screen) |
| **Organic playthrough**     | Scripted journey through the real UI: install gate → port → market → job board → undock → orbit → scan → land → mine → take off → star chart → route → warp, on mobile (and desktop to transit).                                                           | ~50 screenshots                                                                                                 |
| **Automated audit**         | Per state: font-size histogram, tap-target sizes, horizontal overflow, clipped containers, axe-core.                                                                                                                                                       | 86 audits                                                                                                       |
| **Engine & solver reading** | `gameStateMachine*`, `pirates.ts`, `constants.ts`, mining/offline modules and `endgameSimulation.test.ts` (headless full playthrough).                                                                                                                     | see §3                                                                                                          |
| **Prototypes**              | 12 mobile + 3 desktop + 1 foundations board, built as HTML with the app's own tokens, rendered to PNG.                                                                                                                                                     | 16 boards                                                                                                       |

**Limits.** Chromium/WebKit emulation, not a physical iPhone (no real safe-area/notch, rubber-banding, or PWA standalone chrome). Static captures cannot judge animation feel, haptics or audio. Prototypes are non-interactive. Numbers in prototypes are illustrative but consistent with engine constants.

---

## 3. What it takes to play — and win

### 3.1 The loop

```mermaid
flowchart LR
  A[Scan a body<br/>30 s] --> B[Mine an element<br/>30 s to 45 min cycle by rarity]
  B --> C{New element?}
  C -- yes --> D[Codex +1 → victory at 118]
  C -- no --> E[Cargo]
  E --> F[Sell or deliver contract]
  F --> G[Credits]
  G --> H[Buy rare elements at ports<br/>discovers them too]
  H --> D
  D --> K[Choose next system<br/>1 EN and 60 s per LY]
  K --> A
```

### 3.2 The numbers that shape the UX

| Fact (from `constants.ts` / engine)                                                                                                                                                                                                                                                                      | UX consequence                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Win = 118 elements**; mining a body once discovers its elements; rare ones can be bought at ports                                                                                                                                                                                                      | The Codex _is_ the score. It must be visible, tappable and celebrated.                               |
| Energy: 100 max, **+1/min** passive, **1 EN per LY**, **60 s per LY**; 0 regen while mining                                                                                                                                                                                                              | Time-to-full and "can I afford this?" are constant questions; the HUD shows `58 EN` with no max/ETA. |
| Body scan **30 s**; system scan **5 EN**; mining cycle **30 s / 90 s / 5 m / 15 m / 45 m** by rarity                                                                                                                                                                                                     | Long cycles + travel mean the player is mostly _waiting_.                                            |
| Time-skip clicker (`CLICKER_COMBO_BASE 1.35`, decay 800 ms) accelerates scans/mining/warp                                                                                                                                                                                                                | The tap target is a core mechanic, not a gimmick — it deserves the best thumb zone.                  |
| Contracts: **max 4**, deposits, wall-clock deadlines                                                                                                                                                                                                                                                     | Needs a persistent tray and "can I make it?" feedback.                                               |
| Pirates: lane property from the seed (**12 %** safe / **30 %** unsafe-adjacent), **first hop through a pirated lane is always ambushed**, Sol-origin hops immune; evasion meter starts at 50, pirates drain 5/s, a tap adds 5 (up to 2×); toll = **half of the most valuable stack** (empty hold: −5 EN) | The risk is fully computable in advance — the UI simply never shows it.                              |
| Headless bot: ~**27 game-hours / ~1,060 actions per win** (10 seeds: 271 h, 10,593 actions)                                                                                                                                                                                                              | A full run is many sessions; the app must support _resuming_, not just _playing_.                    |

### 3.3 The solver is the player's mental model

The endgame bot decides in this order: **(1)** deliver any contract it can, **(2)** otherwise go to the system with the best _undiscovered-element hint weight ÷ energy_, **(3)** otherwise scan the frontier, **(4)** arbitrage to buy missing rare elements, **(5)** always evade pirates. Every one of these is a question the player asks each check-in — and none has a UI answer today.

| Bot decision                      | Player question                   | UI today                    | Proposed                                                 |
| --------------------------------- | --------------------------------- | --------------------------- | -------------------------------------------------------- |
| Can I deliver a contract here?    | "Anything to hand in?"            | Job Board button, no signal | Active-contract card on Spaceport, ready badge (A8, A10) |
| Best next system by hint ÷ energy | "Where should I go?"              | Identical dotted circles    | **Next** objective + "Where next?" advisor (A3, A9)      |
| Scan the frontier                 | "What is out there?"              | Frontier ring, no hint      | Map lenses, typed nodes, ★ tags (A7)                     |
| Buy missing rare elements         | "What do I still need at market?" | Nothing                     | ★ New-to-Codex flag in market (A6)                       |
| Evade pirates                     | "Is this lane safe?"              | Invisible until ambushed    | Risk lens, stakes line, lane memory (A7)                 |

> **Design principle that falls out of this:** the engine should expose the bot's target-selection as a pure selector that both the headless solver _and_ the UI call. One definition of "what's the best next move", two consumers. That keeps the engine-first rule intact and makes the "Next" strip and the advisor free of UI-owned logic.

---

## 4. Benchmarks — what the genre does well

Claims below are about well-known, general patterns.

| Reference                                            | Pattern worth borrowing                                                                                       | Used in      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------ |
| **Stellaris**                                        | Always-visible resource bar with labels; side "outliner"; map modes; event popups with a clear primary choice | A3, A7, B2   |
| **Master of Orion 2 / Alpha Centauri**               | Discovery as a _moment_: full-screen reveal with a short flavour line                                         | A4           |
| **Endless Space 2**                                  | Galaxy-map lenses (filter the same map by purpose), top-bar resources with context                            | A7, B2       |
| **Sid Meier's Starships** (mobile)                   | Touch-first 4X: big targets, short sessions, map-first                                                        | A7           |
| **Pocket Planes**                                    | Contract board with timers, "can I fulfil this?", arrival notifications                                       | A5, A10, A13 |
| **Egg Inc. / Cookie Clicker / AdVenture Capitalist** | Offline "welcome back" report as a reward moment; big, juicy tap target                                       | A4, A5, A9   |
| **Elite Dangerous / EVE / X4**                       | Commodity market as a sortable table with price vs average and "in hold"                                      | A6, B3       |
| **FTL**                                              | Hazard-coded beacon map; stakes stated before a gamble                                                        | A7           |
| **Out There**                                        | Fuel/resource anxiety made legible; discovery of elements as the loop                                         | A3, A4       |

**Where Space Explorer already compares well:** the dark cyan "mission control" identity, orbit view with a glowing ship, the periodic-table-as-win-condition (unusual and charming), the tap-to-accelerate pirate tug-of-war. **Where it trails:** orientation (what next), feedback (what just happened), and hierarchy (what matters on this screen) — the three things a 4X interface is mostly _for_.

---

## 5. Look and feel today

### 5.1 Mobile (iOS-first)

![Mobile screens today](img/overview-mobile-before.png)

**Works**

- Coherent visual language: navy field, one cyan accent, rarity-coloured element tiles; screens feel like one product.
- A single bright primary action per screen, full-width, ≥ 44 px (`MIN_TOUCH_TARGET_PX = 44`); orbit bodies are exactly 44×44.
- PWA shell: `viewport-fit=cover`, safe-area insets, `apple-mobile-web-app-*` meta, theme colour, install gate that explains the 7-day Safari wipe.
- No horizontal overflow in any of the 22 states; the layout is robust at 390 px.
- Good ideas already in place: orbit view, pirate tug-of-war, offline progression, contracts with deposits, StarBot, achievements.

**Needs work**

| Area            | Observation (evidence)                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Typography**  | 71 % of text nodes ≤ 11 px; the size histogram is 7 px ×31, 8 ×8, 9 ×160, 10 ×126, **11 ×606**, 12 ×132. Monospace micro-copy (`Combo: 0x · Per tap: 1 unit`, `[FRONTIER]`) is 9–10 px.                                   |
| **HUD**         | Chips show `3,425 CR`, `58 EN`, `47/118` and two icon-only counters (contracts, probes) with no labels, no energy max or time-to-full. Titles truncate on long phases (`Pirate Ambush — Traveling t…`, `Unsafe Recove…`). |
| **Orientation** | No "what next" anywhere. Hub help text is a static 11 px sentence that doesn't change with state.                                                                                                                         |
| **Navigation**  | 7 equally weighted drawer tabs (`Nav, Cargo, StarBot, Log, Game, Goals, Debug`) at 11 px; **Game** and **Debug** in the primary bar; the map lives inside a drawer.                                                       |
| **Map**         | ≈ 35 % of the height; nodes are identical dotted rings; labels are mono 9 px; edge text `4.6 LY · 5m` is 9 px; no hazard, port, or Codex signal; no pirate lanes.                                                         |
| **Reward**      | Mining a first-time element gives no reveal; the Codex is a 9 px grid.                                                                                                                                                    |
| **Waiting**     | Warp = a large monospaced `2 minutes, 57 seconds` on an empty screen; scanning/mining = a thin bar.                                                                                                                       |
| **Risk**        | Ambush screen is 10–11 px text and a thin bar; stakes (what is taken) are not stated; the loss screen shows `Thrust Damage −0 EN`; **Cancel Hop (Emergency Drop)** is a red full-width button directly under _Go Faster_. |
| **Market**      | A select-style control plus a stray boxed chevron, `Bid`/`Ask` as tiny chips, the Probe Bay shop repeated underneath, no search/filter, no "do I need this?".                                                             |
| **Spaceport**   | The Probe Bay shop occupies the first fold; Market/Job Board sit below it (the last button is partially clipped).                                                                                                         |
| **Copy**        | `Space Port` vs `Spaceport`; `Set Route` actually launches the warp; `Need 6.976113333333341 EN`.                                                                                                                         |

### 5.2 Desktop and tablet

![Desktop and tablet screens today](img/overview-desktop-before.png)

**Works** — the ≥ 1280 px deck is the right idea: a persistent map beside the active screen, a docked console, a consistent top bar. The map is calmer than on mobile and edge labels show distance and time.

**Needs work**

| Area               | Observation                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Density**        | 64 % of text nodes ≤ 11 px on a 1440 px screen; 9–10 px labels are unreadable at normal viewing distance.                                                               |
| **Hierarchy**      | Map, route panel, orbit view, action area and console all compete; the console (Cargo / contracts) is permanently squeezed into the bottom-right and clips at 1280×720. |
| **Duplication**    | Contracts appear in both the Job Board pane and the console; the map _and_ the Nav route panel show the same route.                                                     |
| **Phone UI reuse** | The right pane renders the phone layouts at 40 % width (market select box, probe shop) — no table, no keyboard, no hover.                                               |
| **Breakpoint**     | The deck starts at **1280 px**. From 431–1279 px you get the phone column centred on black (iPad portrait/landscape-Air, small laptops).                                |
| **Accessibility**  | axe: `scrollable-region-focusable` (serious) on 15/21 desktop states, `color-contrast` (serious) on 4, `aria-valid-attr-value` (critical) on 17/22 mobile states.       |

---

## 6. Plan A — Mobile (priority order)

Every item: **problem → recommendation → inspiration → effort → engine support → prototype**. Effort: S ≲ 1 day, M ≈ 2–4 days, L ≈ 1–2 weeks (including stories, tests and the repo's checklist).

### A1 · Polish & trust sweep — **P0 · S · no engine**

Small things that make a polished game feel unfinished. Full register in [Appendix A](#appendix-a--bug-and-polish-register); the top of it:

- Format all energy/credit numbers through one helper (`Need 7 EN`, never a float; hide `−0`).
- One name: **Spaceport**. `Set Route` → **Engage warp**. `Accelerate Extraction` → **Tap to accelerate**.
- Put **Emergency drop** behind a confirm and demote it (ghost, not full-width red). Put **New run** behind a confirm.
- HUD title: never truncate (shorten the phase name, or put the sub-state on the second line).
- Fix `DropdownAndMenu` (stray chevron button) and `ModalSheet` alert (renders the icon name `AlertTriangle` as text).
- Fix the critical `aria-valid-attr-value` and make scrollable regions keyboard-focusable.

![Foundations board: type, colour, copy, navigation](img/after/f1-foundations.png)

### A2 · Type floor, numbers, colour semantics — **P0 · S–M · no engine**

**Problem.** 71 % of text is ≤ 11 px; cyan is simultaneously the _action_, _selected_, _count_, _tier_ and _success_ colour, so it stops carrying meaning.

**Recommendation.** Floor of **12 px** (labels) / **14–15 px** (body) / **17 px+** (titles) on mobile; one shared `formatEnergy/formatDuration/formatCredits` in `src/lib`; split the palette by role: _action_ (cyan), _success/safe_ (green), _caution_ (amber), _danger_ (red), _rarity ramp_ (used only on elements) — expressed as semantic tokens in `src/index.css`.

**Inspiration.** iOS HIG minimum legible sizes and Dynamic Type thinking; Stellaris' consistent resource colouring.

**Engine.** None. (Formatters are presentation, they live in `src/lib`.)

### A3 · Stable HUD, **Next objective**, 5-tab IA — **P0 · M · pure selector**

**Problem.** The player has to infer the plan; the HUD changes height and chips between phases; seven tabs.

**Recommendation.**

- **Two-row HUD** that never changes height: screen title + context on row 1; _labelled_ chips on row 2 — `3,425 CR`, `58/100 · 42m to full`, `47/118`.
- A **Next** strip under it (one line, tappable): _Scan Cantor b · 2 new Codex elements_, _Fly to Kepler · deliver 1 Cl_, _Arrive at Hertz · deliver 2 K_. It is the player's answer to "what now?" and doubles as a deep link.
- **5 tabs**: **Here** (system / port / mining / warp — whatever you're doing), **Map**, **Hold**, **Missions** (contracts + Codex + goals), **Comms** (StarBot + Log). Game/save/settings and Debug live behind a HUD "⋯".

**Inspiration.** Stellaris top bar + outliner; mobile 4X bottom bars (≤ 5 items).

**Engine.** `nextObjective(state)` — a pure selector in `src/engine` that mirrors the solver's priority list (§3.3) so the bot and the UI share one definition. Time-to-full energy is `(MAX_ENERGY − energy) / PASSIVE_SOLAR_REGEN_PER_MIN` — one more pure helper.

![Hub before / after](img/after/m02-hub-shell.png)

### A4 · Make discovery a moment — **P1 · M · small engine addition**

**Problem.** The win condition happens silently. Mining a first-time element looks like any other tick.

**Recommendation.**

- On mining: a **cycle ring** with a countdown (`2:38 left in this cycle`), a **New** badge on undiscovered elements in the picker, and a tall, thumb-zone **Tap to accelerate** target (it is a core mechanic).
- On first discovery: a **full-screen reveal** — big element tile (rarity-glow), name/category/period, Codex counter (`48 / 118`), the neighbouring tiles in its row, and the _next_ hinted element ("Tc — hinted in Kepler, Leavitt"). Buttons: **Keep mining**, **View Codex**, **Share**.
- Haptics aren't available to iOS web apps (`navigator.vibrate` isn't supported in Safari), so lean on motion, glow, and optional sound.

**Inspiration.** Alpha Centauri / MoO2 discovery moments; Egg Inc. reward pops.

**Engine.** `lastDiscovery` (or a small `pendingEvents` queue: `{type:'ELEMENT_DISCOVERED', symbol, atTick}`) set by the discovery handler and cleared by an `ACK_EVENT` action, so the UI renders it and the bot ignores it. Requires a persistence migration for the new optional field.

![Mining and discovery](img/after/m05-mining-discovery.png)

### A5 · Waiting & return — **P1 · M · engine diff for away report**

**Problem.** The main play states are empty (warp = one number) and the return moment is two lines.

**Recommendation.**

- **Warp / travel:** `Arrives in 2:57` _and_ the clock time, a lane progress track (origin → ship → destination), "While you wait" cards (the contract it serves, destination hints, optional **Notify on arrival**), a primary **Tap to go faster**, and **Emergency drop…** as a ghost action that opens a confirm sheet explaining the cost.
- **While you were away:** a bottom-sheet report — what finished (arrived, mined), what you gained (energy +37), what is waiting (contract ready to deliver, +228 CR) and what was lost (expired supply contract, −57 CR deposit) — ending with the best next action.

**Inspiration.** Pocket Planes flight timers; Egg Inc./Cookie Clicker away summaries.

**Engine.** `offlineProgression` already advances the state; add a pure `summarizeAway(before, after)` that returns a structured report (arrivals, energy delta, contract changes). Push alerts for iOS 16.4+ installed PWAs need a server-side Web Push sender — flag as **A13**, not engine.

![Warp / travel](img/after/m06-warp.png)

![While you were away](img/after/m09-away.png)

### A6 · Market redesign — **P1 · M · no engine**

**Problem.** The trade UI is a select box with a stray chevron, tiny Bid/Ask chips, no search or filter, and the Probe Bay shop repeated under it. The key question — "which of these do I still need?" — has no answer.

**Recommendation.** A **list-first** market: search + filter pills (`All · In hold · ★ For Codex · Rare+`), rows with rarity tile, name, hold quantity, price and **vs-average** delta (▼ green = cheap), a **★ New** badge on elements missing from the Codex. Tapping opens a **bottom sheet** (thumb reach) with Buy/Sell toggle, stepper, "You'll have 3,013 CR left", and a plain **Buy 1 Gold · 412 CR** button. Move probes to the Spaceport hub.

**Inspiration.** Elite/EVE/X4 commodity tables; iOS sheets with detents.

**Engine.** None (price vs average derives from existing market data).

![Market](img/after/m04-market.png)

### A7 · Map-first Star Chart + risk — **P1 · L · `knownPirateEdgeIds`**

**Problem.** The map is the most 4X surface of the game and gets ~35 % of the screen. Nodes are identical; pirate lanes are invisible even though they are deterministic and the first hop through one is _always_ ambushed. The ambush screen doesn't say what you stand to lose.

**Recommendation.**

- Give the map **≥ 55 % of the screen** (Map is its own tab; no drawer header).
- **Lenses** as pills — _Route · ★ Codex · ☠ Risk · Ports_ — that re-colour the same map by purpose.
- **Typed nodes**: ship, port, visited, frontier, unknown (`?`), ★ Codex-target; a red `!` for risk; short labels (≥ 12 px) with a tag line (`★ S · Ti`, `unscanned`).
- **Labelled lanes** (`1 LY`), **red dashed ☠ lanes with the pirate chance** once known.
- A **route peek sheet**: `Route to Hertz · 2 hops · 3 EN · 3 min · Arrive with 55 EN · ✓ Safe lanes` and a clear **Engage warp**.
- **Ambush screen with stakes up front** (from `computePirateToll`: _"Lose 1 × Gold — half of your most valuable stack; an empty hold costs thrusters instead"_), a bold tug-of-war meter, one huge **Evade!** tap target; **loss screen teaches**: what was taken, that the lane is now marked ☠ on your chart, one next step.

**Inspiration.** FTL hazard-coded beacons; Endless Space 2 lenses; Starships mobile map.

**Engine.** `knownPirateEdgeIds: string[]` in state, populated when you are ambushed, when a probe/scan covers the lane, or (design choice) from a "Survey probe" report — seed-reproducible, bot-visible. Without it the ☠ lens can't exist; the bot gains nothing but can ignore it. Needs a persistence migration (default `[]`).

![Star Chart](img/after/m07-star-chart.png)

![Pirate ambush and loss](img/after/m08-pirates.png)

### A8 · Spaceport as a hub — **P2 · S–M · no engine**

**Problem.** The probe shop takes the first fold; Market and Job Board are below it; four equal-weight buttons.

**Recommendation.** A 2×2 tile grid — **Market** (`★ 2 for Codex`), **Job board** (`2 new`), **Star map**, **Probe bay** (collapsed) — an **active-contract card** on top, a StarBot hint row, and one **Undock to orbit** CTA.

![Spaceport](img/after/m03-spaceport.png)

### A9 · Codex as a planning tool ("Where next?") — **P2 · M · shared selector**

**Problem.** The periodic table is the scoreboard and the planning surface, yet it is 9 px, not tappable, and doesn't connect to "where do I find this".

**Recommendation.** The **Missions → Codex** tab: a **Where next?** card ranking destinations by _new elements ÷ energy_ with pirate-risk chips and a **Go** button, above a hint-aware table (discovered / hinted-nearby / unknown). The 18-column table is a _minimap_ (cells are glanceable, double-tap zoom, tap to open a detail sheet); list view as an alternative.

**Inspiration.** Out There's fuel/value readouts; 4X "advisor" panels.

**Engine.** `rankDestinations(state)` — the same function the bot uses to pick targets (§3.3).

![Codex advisor](img/after/m11-codex-targets.png)

### A10 · Job board v2 — **P2 · M · no engine**

**Problem.** Dense rows with jargon chips (`Local`, `Session`, `Element Supply`), no feasibility, and "Leave Job Board" as the only button.

**Recommendation.** A tray of **active contracts** with live progress, **decision-ready cards** (reward, **CR per EN**, route and deadline, a status chip: _In hold ✓ / Need 2 · buy here / Ready_), a sort row (`Best CR/EN · Soonest · ★ On the way`), and an **Accept** CTA that states the deposit.

**Inspiration.** Pocket Planes job board.

![Job board](img/after/m12-jobboard.png)

### A11 · First-launch mission brief — **P2 · S · no engine**

**Problem.** The first thing a new player sees is a nearly empty "Install Required" screen; the premise (118 elements) is never stated.

**Recommendation.** A **Mission brief**: the premise, the three-step loop, "1–3 minute check-ins, mining continues while you're away", one **Begin mission** CTA. The iOS install prompt becomes a soft, dismissible card beneath it (the Safari storage-wipe explanation stays, in a "How?" sheet).

![First launch](img/after/m01-first-launch.png)

### A12 · Victory as a trophy — **P2 · S–M · run-stat counters**

**Problem.** A flat stats card and a **red "Start New Run"** next to "Continue".

**Recommendation.** The completed periodic table as the hero (rarity-coloured), 3 stats incl. **game time**, **Share Codex** (image), **Keep exploring · Endless** (primary), **New galaxy…** behind a confirm.

**Engine.** A `playTimeSeconds`/tick counter in state (or derive it from ticks), migration default `0`.

![Victory](img/after/m10-victory.png)

### A13 · New mechanics (ideas, not validated) — **P3 · L · engine**

| Idea                                                                                                                                                     | Why it fits the 1–3 min rhythm                                                                         | Engine / platform                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **Autopilot / action queue** ("StarBot, go to Cantor and mine Mo")                                                                                       | The bot already plays headlessly; exposing it as an opt-in queue turns long waits into one decision.   | New actions (`QUEUE_PLAN`), plan executor in the engine; must stay seed-reproducible.                      |
| **Push alerts** (arrival, cycle done, contract deadline)                                                                                                 | iOS 16.4+ installed PWAs support Web Push; the deadline/arrival times are already known to the engine. | Not engine: service-worker + a small push backend; local-only notification triggers are unreliable on iOS. |
| **Codex sets** (alkali metals, noble gases, …)                                                                                                           | Mini-goals/short-term wins for check-ins, derived from element data.                                   | Light: derived selectors + achievements.                                                                   |
| ~~**Credit sinks** (ship upgrades: thrusters −EN/LY, evasion bonus, hold)~~ **Rejected — forbidden by the repo's exclusions; see the corrections note.** | Credits currently buy probes and rare elements; late game needs sinks.                                 | Do not build. Use probe tiers, deposits or Codex-set bonuses instead.                                      |
| **Probe-revealed lane intel**                                                                                                                            | Gives probes a second job; deepens risk planning (A7).                                                 | Extends `knownPirateEdgeIds`.                                                                              |

---

## 7. Plan B — Desktop and tablet (priority order)

### B1 · 1280×720 + legibility pass — **P0 · S**

- Type floor **13 px** (desktop labels), 14–15 px body; the console no longer clips at 720 px tall (scroll with a visible fade).
- Remove duplicate surfaces: contracts live in **Missions** only; the route panel lives on the map.
- Make scrollable panels keyboard-focusable (axe `scrollable-region-focusable`), fix `color-contrast` hits, enlarge the 24×30 route "Remove" buttons.

### B2 · Command Deck v2 — **P1 · L**

**Problem.** The deck has the right shape (map left, context right) but no hierarchy: five stacked panels, a phone UI on the right.

**Recommendation.** A **labelled top bar** (wordmark, place + safety, credits, **energy meter with time-to-full**, **Codex meter**, contracts, and the **Next** objective pill); a **map-first left pane** with lenses, legend, zoom and a **route tray** (`12 LY · 12 EN · 12 min · Safe lanes · Engage warp ⏎`); a calm **context pane** (system view, selected body with ★ hints, one primary action with its shortcut); one **docked console** with real tabs (`Hold · Missions · Codex · Log · StarBot`) and a table instead of cards.

**Inspiration.** Stellaris outliner and top bar; X4/Elite panel layout.

![Command deck v2](img/after/d1-command-deck.png)

### B3 · Market as a table + trade ticket — **P1 · M**

Sortable columns (Element, Rarity, **Hold**, **Bid**, **Ask**, **vs avg**), search with `/`, filter pills including **★ For Codex** and **Needed for contract**, a **ticket** on the right (qty, total, credits after, **Codex after: 48/118**), contracts you can serve with this stock, keyboard hints.

![Market table](img/after/d2-market.png)

### B4 · Job board decision table + route preview — **P2 · M**

Table with reward, **CR/EN**, deadline and status; a live **route preview** of the selected contract and a **feasibility** line (`19 m 59 s · 16 m spare`).

![Job board decision table](img/after/d3-jobboard.png)

### B5 · Keyboard and pointer — **P2 · S–M**

Shortcuts (`M` map, `S` scan, `⏎` confirm, `Esc` back, `/` search, `↑↓` select), hover cards on map nodes (hints, distance, risk), visible focus rings, tooltips on every icon-only control. Shortcuts dispatch the same engine actions as taps.

### B6 · Tablet and small laptop (431–1279 px) — **P2 · M**

**Problem.** Anything under 1280 px gets the centred phone column with dead side space (iPad Air landscape is 1180 px).

**Recommendation.** Lower the deck breakpoint to **~1024 px** with a collapsible console; for 768–1023 px use a **two-column split** (map | active screen) instead of a bottom drawer; keep the 5-tab bar for < 768 px.

![Tablet today](img/before/t-hub.png)

### B7 · Desktop extras — **P3**

A persistent **Codex rail** (periodic table always visible), a log ticker, multi-hop route editing by dragging on the map.

---

## 8. Shared foundations

| #   | Foundation                                                                 | Notes                                                                                                                                                         |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Semantic colour tokens** (action / success / caution / danger / rarity)  | `src/index.css` `@theme`; replaces ad-hoc cyan uses. See the foundations board above.                                                                         |
| C2  | **Type scale** (12/14/17/26 mobile, 13/14/16/22 desktop)                   | One scale; lint-friendly (Tailwind tokens).                                                                                                                   |
| C3  | **Formatting helpers** (`formatEnergy`, `formatDuration`, `formatCredits`) | `src/lib`; used by HUD, route panel, market, contract cards (DRY).                                                                                            |
| C4  | **New elemental components** (per repo rules, with stories _first_)        | `ObjectiveStrip`, `CycleRing`, `RevealCard`, `LaneProgress`, `RouteSheet`, `DataTable`, `FilterPills` (compose `PillGroup`), `BottomSheet` (on `ModalSheet`). |
| C5  | **Motion & feedback**                                                      | Ring fill, reveal glow, meter easing; respect `prefers-reduced-motion`; no haptics on iOS web.                                                                |
| C6  | **Accessibility baseline**                                                 | Fix `aria-valid-attr-value`, add landmarks/heading-1, focusable scroll regions, 4.5:1 contrast, labels for icon-only chips.                                   |

---

## 9. Engine support and risks

All of this keeps the **engine-first** rule: outcomes and selectors live in `src/engine`, are pure, seed-reproducible, and are playable by the headless bot.

| Need                           | Where                     | Used by | Notes                                                                                        |
| ------------------------------ | ------------------------- | ------- | -------------------------------------------------------------------------------------------- |
| `nextObjective(state)`         | `src/engine` (selector)   | A3, B2  | Shares the solver's priority list. Add tests with the existing endgame fixtures.             |
| `rankDestinations(state)`      | `src/engine` (selector)   | A9, bot | Hint weight ÷ energy, pirate-risk aware; the bot refactors to call it (no behaviour change). |
| `timeToFullEnergy(state)`      | `src/engine`              | A3, A5  | Trivial; keeps the HUD from computing game rules.                                            |
| `lastDiscovery` / event queue  | state + `ACK_EVENT`       | A4      | Optional field; persistence migration; bot ignores it.                                       |
| `summarizeAway(before, after)` | `offlineProgression`      | A5      | Pure diff of the state before/after the offline catch-up.                                    |
| `knownPirateEdgeIds`           | state                     | A7      | Set on ambush / probe report; default `[]`; migration; ☠ lens reads it.                      |
| Run stats (`playTimeSeconds`)  | state                     | A12     | Optional.                                                                                    |
| Push backend                   | outside the repo's engine | A13     | Web Push for installed iOS PWAs; privacy/ops decision.                                       |

**Risks and gaps**

- **Save compatibility.** Every new state field needs a default and a migration in the persistence layer; add tests for old saves.
- **Bot parity.** Selectors that the bot also uses must not change its outcomes — keep the `endgameSimulation` run green on all 10 seeds.
- **Repo rules.** New UI = elemental components + stories before screens; layer boundaries (components may only import engine _types_/constants/render-math; selectors reach UI through hooks); per-function budgets (≤ 150 lines in components); ≥ 85 % diff coverage; no pixel-snapshot tests (assert geometry/ARIA instead).
- **Prototype caveats.** Numbers in the prototypes are plausible but hand-written; the 18-column Codex table needs a real zoom/pan interaction to meet touch-target rules; the ☠ lens only becomes useful once lane intel exists.
- **iOS specifics not testable here.** Real-device safe-area, rubber-banding, standalone chrome and Web Push behaviour need a device pass.

---

## 10. Suggested sequencing

| Milestone                            | Contents                  | Why now                                                                            |
| ------------------------------------ | ------------------------- | ---------------------------------------------------------------------------------- |
| **R1 · Trust & legibility** (≈ 1 wk) | A1, A2, B1                | Highest perceived-quality gain per line of code; unblocks everything else.         |
| **R2 · Orientation** (≈ 1–1.5 wk)    | A3 (+ selectors), A8, A11 | Answers "what now?" in every state.                                                |
| **R3 · Reward & waiting** (≈ 1.5 wk) | A4, A5                    | Turns the dominant states (waiting, returning) and the win condition into moments. |
| **R4 · Decision tools** (≈ 2 wk)     | A6, A9, A10, A7           | Market, advisor, contracts, map-first chart + pirate intel.                        |
| **R5 · Desktop deck v2** (≈ 2 wk)    | B2–B6                     | Reuses R2–R4 components and selectors.                                             |
| **R6 · Mechanics** (open-ended)      | A12 (trophy), A13         | Only after the feedback loops above exist.                                         |

**Not recommended:** a mandatory tutorial wall; timers that punish short sessions; replacing the periodic-table metaphor; a new visual identity (the brief is to evolve the current look); hiding the energy economy.

---

## 11. Open questions and assumptions

1. **Audience.** I assumed casual idle/clicker players new to 4X (hence the brief, objective strip and advisor). If the target is genre veterans, B2/B5 move up and A11 shrinks.
2. **Push notifications.** Is a small push backend acceptable (privacy, hosting)? Without it, "notify on arrival" can't be reliable on iOS.
3. **Debug / Game tabs.** Are they meant to ship to players? Plan assumes they move behind a "⋯" menu.
4. **Appetite for autopilot.** An opt-in queue changes the feel from active to managerial; worth a quick playtest before committing.
5. **Sharing.** Is a share image for the completed Codex desirable, and what should it (not) contain?
6. **Tablet priority.** How important are iPad and sub-1280 laptop users relative to phones?

---

## Appendix A — Bug and polish register

Severity: **H** breaks trust/accessibility, **M** noticeable, **L** polish. "(verify)" = observed in a static capture only.

| #   | Where                    | Observation                                                                                                                                                                       | Sev | Fix                                         |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | ------------------------------------------- |
| 1   | Low-energy route CTA     | `Insufficient Energy (Need 6.976113333333341 EN)` — raw float                                                                                                                     | H   | `formatEnergy` (A1/C3)                      |
| 2   | Pirate loss              | `Thrust Damage −0 EN` shown when nothing was lost                                                                                                                                 | M   | Hide zero rows                              |
| 3   | HUD title                | Truncates on long phases: `Pirate Ambush — Traveling t…`, `Unsafe Recove…`, `Cargo Lost Traveling to Le…`                                                                         | M   | Shorter phase names / two-line title        |
| 4   | `DropdownAndMenu`        | A boxed chevron button renders under the select (Storybook and Market)                                                                                                            | M   | Remove or attach to the select              |
| 5   | `ModalSheet` alert story | Icon rendered as the text `AlertTriangle`; an empty bordered button with `×`                                                                                                      | M   | Render the icon component; label the button |
| 6   | Copy                     | `Space Port` / `Spaceport`                                                                                                                                                        | L   | One name                                    |
| 7   | Route                    | `Set Route` launches the warp                                                                                                                                                     | M   | `Engage warp`                               |
| 8   | Warp                     | `Cancel Hop (Emergency Drop)` full-width red beside the primary, no confirmation observed                                                                                         | H   | Ghost action + confirm sheet                |
| 9   | Victory                  | `Start New Run` is a red, un-confirmed destructive action (verify)                                                                                                                | M   | Confirm; relabel `New galaxy…`              |
| 10  | Tab bar                  | 7 tabs; `Game` and `Debug` in the primary bar; labels 11 px                                                                                                                       | M   | 5 tabs (A3)                                 |
| 11  | Micro-copy               | Mono 9–10 px: `Combo: 0x · Per tap: 1 unit`, `[FRONTIER]`, edge labels                                                                                                            | M   | Type floor (A2)                             |
| 12  | Nav drawer               | `Edit Route / System Info` and zoom controls overlay the top of the map and cover nodes                                                                                           | M   | Map-first chart (A7)                        |
| 13  | Scan in progress         | Mostly empty screen with a 4 px bar                                                                                                                                               | M   | Ring + body card (A4)                       |
| 14  | Help bar                 | Static 11 px sentence under every screen, doesn't change with state                                                                                                               | L   | Replace with **Next** (A3)                  |
| 15  | axe                      | `aria-valid-attr-value` (critical) on 17/22 mobile states; `page-has-heading-one`, `region` on all; `scrollable-region-focusable` on 15/21 desktop; `color-contrast` on 4 desktop | H   | C6                                          |
| 16  | Tablet / small laptop    | 431–1279 px renders a centred phone column with dead space                                                                                                                        | M   | B6                                          |
| 17  | 1280×720                 | Console list clips; contracts shown twice                                                                                                                                         | M   | B1                                          |
| 18  | Desktop route remove     | `Remove <system>` buttons 24×30 px                                                                                                                                                | L   | ≥ 28 px hit area                            |
| 19  | Storybook map stories    | Zoom in/out buttons report `pointer-events: none` (verify intended)                                                                                                               | L   | Check disabled states                       |

## Appendix B — Automated audit results

| Metric                          |              Mobile 390 (22 states) | Tablet 820 (22) |                                      Desktop 1440 (21) | Desktop 1280 (21) |
| ------------------------------- | ----------------------------------: | --------------: | -----------------------------------------------------: | ----------------: |
| Text nodes ≤ 11 px              |                          **71.1 %** |          71.1 % |                                             **64.4 %** |            64.4 % |
| Smallest sizes seen             |                                7 px |            7 px |                                                   7 px |              7 px |
| Tap targets below threshold     | 34 (44×44 orbit bodies at the edge) |              32 |                              12 (route `Remove` 24×30) |                12 |
| States with horizontal overflow |                                   0 |               0 |                                                      0 |                 0 |
| States with clipped containers  |                                  11 |               3 |                                                      0 |                 0 |
| axe critical                    |         `aria-valid-attr-value` ×17 |             ×17 |                                                      – |                 – |
| axe serious                     |    `scrollable-region-focusable` ×2 |               – | `scrollable-region-focusable` ×15, `color-contrast` ×4 |              same |

Font-size histogram, mobile (text nodes): 7 px 31 · 8 px 8 · 9 px 160 · 10 px 126 · **11 px 606** · 12 px 132 · 14 px 178 · 16 px 38 · 18 px 27 · 20 px 2 · 24 px 1.

## Appendix C — Storybook notes

![Elemental UI stories (mobile)](img/storybook-elemental-sweep.png)

- **Elemental UI** (ActionButton, StatusBadge, ProgressMeter, InputControls, Tabs, ModalSheet, HelpBar, CadenceClickerButton): the system is consistent and token-driven. Issues: disabled buttons are low-contrast; ProgressMeter labels are 11 px; the stepper `−` glyph is tiny while `Max` is an unbordered label; the alert modal renders an icon name as text; the Dropdown has a stray chevron trigger.
- **Screens / drawer / map** stories render the same issues as the live app (small type, identical node dots). The Desktop-deck stories at 1280×800 and 1440×900 are good regression anchors for B1/B2.
- **Interaction errors** (8 across both viewports): the sweep's `Zoom in` / `Zoom out` clicks hit `pointer-events: none` in two map stories — check whether that is the intended disabled state.

## Appendix D — Files and reproduction

| Path                                                          | What                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `docs/UX/UX_REVIEW.md`                                        | This report                                                               |
| `docs/UX/AI_HANDOFF_IMPLEMENTATION_PLAN.md`                   | Implementation plan and context for the AI/engineer building this         |
| `docs/UX/img/before/*.png`                                    | 32 captures of the current UI (mobile `m-*`, desktop `d-*`, tablet `t-*`) |
| `docs/UX/img/after/*.png`                                     | 16 prototype boards (mobile `m01–m12`, desktop `d1–d3`, `f1` foundations) |
| `docs/UX/img/overview-*.png`, `storybook-elemental-sweep.png` | Contact sheets                                                            |
| `docs/UX/mockups/*.html`, `mock.css`, `mock.js`               | Editable prototype sources (use the app's tokens)                         |

The capture and render tooling (Playwright scenarios built on `src/engine/gameStateMachine` + `tests/e2e/helpers/seedIndexedDb.ts`, Storybook sweep, audit, mock-up renderer) lives in the gitignored `artifacts/ux-review/` folder and was not added to the repo. To regenerate the images: serve the production build (`npx vite preview --port 4173`), run the capture spec, then render each mock-up page at its `mock-size` with `deviceScaleFactor` as declared in its `<meta name="mock-size">`.

> **Repo note:** `CLAUDE.md` normally says screenshots must not be committed (they are attached to PRs via `gh --attach`). The requester explicitly asked for the plan and screenshots to be committed under `docs/UX/`, so this folder is a deliberate, documented exception. Do not add further screenshots to the repo outside this folder. The mock-up renderer reads `<meta name="mock-size">` and, in its original (gitignored) form, wrote to `docs/ux-review/img/after`; point it at `docs/UX/img/after` if you re-run it.
