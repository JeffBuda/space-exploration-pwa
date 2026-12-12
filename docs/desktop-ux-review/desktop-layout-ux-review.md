# Desktop Layout UX Review — Prioritized Suggestions (v2)

Status: **Proposal for review, all questions answered.** No screen code changes are made by
this document. Version 2 folds in the owner’s answers to all 14 open questions from v1
(see [Resolved decisions](#resolved-decisions-q1q14)), reformats every main story as
**side-by-side before/after**, and adds ten original ideas (S13–S22) beyond the original
complaints.

## How to read this document

- **Before** = real captures: Storybook desktop stories at 1440×900
  (`01-Screens/Screen (Desktop)`) plus the owner-supplied live screenshot at ~1920px.
  Assets: [`assets/before/`](assets/before/) (owner-approved exception to the repo’s
  never-commit-screenshots rule, because the images are the deliverable).
- **After** = annotated wireframe concepts rendered for this review, **not** implemented
  screens. Assets: [`assets/after/`](assets/after/). Orange badges ①②③… are explained
  in the story text.
- Every story follows the same shape: user story → **side-by-side before/after** →
  implementation against existing files → **Mobile (iOS) guard** → acceptance criteria.
- Priorities: **P0** do first, **P1** next, **P2** valuable, **P3** defer/reject noted.

## The problem in one comparison

<table>
<tr><th>Before — live game, mining at ~1920px (real screenshot)</th><th>After — mining focus stage (concept, S3)</th></tr>
<tr>
<td><img src="assets/before/user-supplied-mining-1920.png" width="780" alt="Before: mining ring small, route planner and console dominate"></td>
<td><img src="assets/after/mining-focus-stage.png" width="780" alt="After: extraction ring fills the stage, panels collapsed to rails"></td>
</tr>
</table>

The ring — the actual game — goes from ~180px in a side column to the centrepiece;
the route planner (~380px tall) and always-open console shrink to one-line summaries.

## Evidence: complaints, measured

Deck today ([Screen.tsx](/home/jeff/space-exploration-pwa/src/components/layout/Screen.tsx),
[DesktopDeck.tsx](/home/jeff/space-exploration-pwa/src/components/layout/DesktopDeck.tsx),
[DockedConsoleTabs.tsx](/home/jeff/space-exploration-pwa/src/components/layout/DockedConsoleTabs.tsx)):
≥1280px two-column deck, map default 58% (draggable 35–75%), command pane right, console
**always open** (min 120px / default 280px / max 640px, gripper-drag only, no collapse),
route planner permanently under the map in the Nav tab.

| #   | Problem                                                          | Measured                                                                                                                                           |
| --- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Elements overly large / spread out                               | At ~1920px, cargo/itinerary rows are 44–56px slabs; phone-column rows stretch ~700px wide; stage is uncapped (`xl:max-w-none`)                     |
| 2   | Slider panels don’t collapse by click                            | Splitters exist (`SplitDivider`, `DrawerGripper`) but no collapse toggle on console or route planner; console taxes ≥31% of a 900px window forever |
| 3   | Nav route list eats real estate, rarely used                     | Live: tabs + origin/energy block + itinerary + probe panel + buttons ≈ **380px ≈ 35% of map-pane height**                                          |
| 4   | Minigames sidelined when active                                  | Mining/transit/scan/pirate render as cards in the ~42% right column                                                                                |
| 5   | Storybook desktop stories hide the map (found in review)         | All 1440×900 captures show an **empty black map pane** (sparse `drawerData`)                                                                       |
| 6   | Stats duplicated between HUD and screen badges (found in review) | Live screenshot repeats CR/EN in HUD, mining header and console                                                                                    |

### Before gallery — Storybook desktop, 1440×900 (map pane blank in stories, see S11)

<table>
<tr><td><img src="assets/before/landed-mining-1440.png" width="780" alt="LandedMining story"></td><td><img src="assets/before/star-system-hub-1440.png" width="780" alt="StarSystemHub story"></td></tr>
<tr><td><img src="assets/before/spaceport-market-1440.png" width="780" alt="SpaceportMarket story"></td><td><img src="assets/before/in-transit-1440.png" width="780" alt="InTransit story"></td></tr>
<tr><td><img src="assets/before/spaceport-job-board-1440.png" width="780" alt="SpaceportJobBoard story"></td><td><img src="assets/before/pirate-encounter-1440.png" width="780" alt="PirateEncounter story"></td></tr>
<tr><td><img src="assets/before/orbiting-scanning-1440.png" width="780" alt="OrbitingBodyAndScanning story"></td><td><img src="assets/before/desktop-deck-1440.png" width="780" alt="DesktopDeck story"></td></tr>
</table>

## Resolved decisions (Q1–Q14)

All fourteen v1 questions were put to the owner with a recommendation; answers:

| Q   | Question (short)                 | Decision                                                                                                                                                        |
| --- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Stage cap value                  | **Cap 1920px, centred.** Gutters beyond; rows capped inside.                                                                                                    |
| Q2  | Behaviour at 1280–1439px         | **StarBot must always be reachable at every width** (minimized/tab/drawer is fine). Below 1440px StarBot degrades to a console tab; rails shrink. Never absent. |
| Q3  | Focus-stage entry                | **Auto-enter** on minigame phases; Esc/phase-exit restores the exact prior layout.                                                                              |
| Q4  | Focus phases + loss screens      | Mining/transit/scanning/pirate-encounter focus; **PirateLoss/UnsafeRecovery/LandingHazard are stage-filling sheets**.                                           |
| Q5  | StarBot presentation             | **Docked panel replaces the console chat tab** on desktop (collapsible; see S6 for the <1440px and focus-stage cases).                                          |
| Q6  | Icon rail vs collapsed tab strip | **Collapsed tab strip; skip the permanent rail** (S12 rejected/deferred).                                                                                       |
| Q7  | Density default                  | **Dense suggested at ≥1920px** (opt-out to compact, remembered); compact default below.                                                                         |
| Q8  | Desktop target floor             | **26px dense / 30px compact** (existing tiers). 44px stays mobile-only.                                                                                         |
| Q9  | Keyboard set                     | **Core set + `1–4` map modes + `M` full-screen map + `?` help.** (Power additions went to originals S13/S15.)                                                   |
| Q10 | Hover preview depth              | **One-liner on hover, click/focus pins the full card.**                                                                                                         |
| Q11 | Panel memory                     | **One global layout**; focus stage temporarily overrides and restores it.                                                                                       |
| Q12 | Market/board extras              | **Search + held-only filter now; sorting deferred.**                                                                                                            |
| Q13 | Storybook fixtures               | **Late-game fixtures only** (route in flight, Boltzmann mining, full cargo). Early-game coverage trade-off noted in S11.                                        |
| Q14 | Hero screen                      | **The minigame stage wins.** Map/panels yield to it.                                                                                                            |

Plus the v1 confirmations: breakpoint stays ≥1280px; committed screenshot assets;
keyboard story in scope (now fully specified in S7).

## Design principles (Endless Sky / Stellaris patterns)

1. **Minigame is the hero when active** (Q14); the map is home otherwise; everything else is summoned.
2. **Every panel collapses by click and keyboard**; splitters double-click-reset (existing convention).
3. **Nothing stretches past reading length** — stage capped at Q1’s 1920px, tables ~1100px.
4. **Density is a platform token system** ([index.css](/home/jeff/space-exploration-pwa/src/index.css) `[data-desktop-density]`), extended to rows/cards — never per-screen sizes.
5. **Hover is free information**; shortcuts make the whole loop mouse-free.
6. **Engine-first preserved**: layout state derives from existing `gamePhase`; timers/logic stay in `src/engine/`; the map canvas stays **mounted once** — collapse changes size/visibility, never unmounts.
7. **StarBot is never more than one action away** at any width (Q2) — docked ≥1440px, console tab below, summonable strip inside the focus stage.

## Screen-by-screen audit

| Screen (desktop story)                   | Primary desktop defect → story                                              |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| Desktop Deck (1440 / 1280 / dense)       | No stage cap, permanent console+route → S1, S2, S4                          |
| StarSystemHub                            | Route planner permanent; orbit rows are phone slabs → S2, S5, S10           |
| SpaceportWelcome                         | Permanent taxes; welcome card stretches → S1, S4                            |
| SpaceportJobBoard (+ desktop variants)   | Phone cards stretched to column width; no search → S9, S18                  |
| SpaceportMarket                          | `TradeRow` cells float apart at 1920px → S4, S5, S9, S22                    |
| InTransit                                | Warp timer small, map irrelevant mid-warp → S3, S15                         |
| OrbitingBodyAndScanning                  | Scan CTA competes with static list → S3                                     |
| LandingApproachAndHazard                 | Hazard deserves a stage sheet → S3 (Q4)                                     |
| LandedMining                             | Worst offender in live screenshot → S3, S5, S19, S20                        |
| PirateEncounter                          | Timed meter at card scale → S3, S19                                         |
| PirateLoss / UnsafeRecovery              | Consequences presented as small cards → S3 stage sheets                     |
| InstallGate / WelcomeBriefing            | Deck chrome around a gate screen → S4 (centre the gate in the capped stage) |
| CodexVictory                             | Overlay over busy deck → stage-sheet pattern (S3/Q4)                        |
| Docked console tabs (Cargo/StarBot/Log…) | Always-open, drag-only → S1; StarBot → S6                                   |
| StarMapCanvas / Zoom / Transit stories   | Map chrome is phone-stacked slabs → S8, S17                                 |
| TopHudBar                                | Duplicated stats, wraps instead of prioritising → S5, S16                   |

---

## Prioritized stories (v1 backlog, updated with Q-answers)

### S1 (P0) — Click-to-collapse docked console

> **As a** desktop captain, **I want** one click (or `[`/`]`) to collapse the console to its
> tab bar, **so that** the screen and map reclaim the height.

<table>
<tr><th>Before — console pinned open (280px, 2 cargo rows + emptiness)</th><th>After — collapsed to tab bar, map extended</th></tr>
<tr><td><img src="assets/before/landed-mining-1440.png" width="780" alt="Before: console always open"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: console collapsed strip"></td></tr>
</table>

- **Implementation:** collapsed flag in `useDesktopPrefs`/`desktopPrefs.ts` beside `drawerHeightPx`; `DockedConsoleTabs` renders 32px strip when collapsed, panels stay mounted (`display:none`, so StarBot/log scroll survives); badges remain on strip; gripper double-click still resets height.
- **Mobile guard:** component exists only inside `DesktopDeck` (≥1280px); mobile `BottomDrawer` untouched.
- **Acceptance:** collapse/reopen by click + keyboard, persisted, canvas never remounts (e2e geometry), state survives screen changes.

### S2 (P0) — Route planner becomes a collapsed strip

> **As a** captain who plots once then trades/mines, **I want** a one-line route strip
> (“Route to Sol · 20 EN · 4 hops · **Engage warp**”), **so that** the map keeps its height
> and the itinerary appears only on demand.

<table>
<tr><th>Before — planner ≈35% of map pane (live screenshot)</th><th>After — ① strip, ③ Engage stays visible</th></tr>
<tr><td><img src="assets/before/user-supplied-mining-1920.png" width="780" alt="Before: permanent route planner"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: collapsed route strip"></td></tr>
</table>

- **Implementation:** split [NavTab.tsx](/home/jeff/space-exploration-pwa/src/components/layout/drawer/NavTab.tsx) into `RouteStrip` (summary from existing `computeRouteSummary` via shell props) + existing itinerary body when expanded (max ~40vh, scrollable; probe panel moves inside). Deck-only variant prop from `ScreenBody`; mobile Nav tab renders as today. `Esc` collapses.
- **Acceptance:** strip ≤52px; map gains ≥300px height at 1080p; node-tap plotting + Engage/Clear work collapsed and expanded; strip updates live while plotting.

### S3 (P0) — Minigame focus stage (auto-enter, Q3/Q4/Q14)

> **As a** player mid-extraction, **I want** ring, timer, element choice and the tap target
> to fill the stage with map/console collapsed, **so that** the minigame is unmistakably primary.

<table>
<tr><th>Before — transit card in right column</th><th>After — transit theatre: timer, timeline, follow-cam PiP (S15)</th></tr>
<tr><td><img src="assets/before/in-transit-1440.png" width="780" alt="Before: transit in side column"></td><td><img src="assets/after/transit-theatre.png" width="780" alt="After: transit focus stage"></td></tr>
</table>

<table>
<tr><th>Before — pirate meter at card scale</th><th>After — mining focus stage (same pattern for pirate/scanning)</th></tr>
<tr><td><img src="assets/before/pirate-encounter-1440.png" width="780" alt="Before: pirate encounter card"></td><td><img src="assets/after/mining-focus-stage.png" width="780" alt="After: focus stage"></td></tr>
</table>

- **Implementation (layout-only):** `focusStage` in desktop prefs, auto-entered when `gamePhase` ∈ cadence set (Q4), remembered prior layout restored on Esc/button/phase-exit (Q11 global memory). Loss/hazard phases render stage-filling sheets reusing existing screens. Map collapses by size/visibility — canvas stays mounted once. Pirate CTA receives focus on entry so acting never requires Esc first.
- **Acceptance:** stage ≥60% window width in cadence phases; `Space` taps (S7 rules); exact layout restoration; no engine files touched; works at 1280px with rails shrunk (Q2), StarBot still summonable inside the stage.

### S4 (P0) — Cap and centre the stage at 1920px (Q1)

> **As a** player on a wide monitor, **I want** the deck centred at ≤1920px with quiet
> gutters, **so that** rows stop stretching across the glass.

<table>
<tr><th>Before — uncapped fluid deck (`xl:max-w-none`)</th><th>After — capped stage, gutters, table content ≤1100px</th></tr>
<tr><td><img src="assets/before/star-system-hub-1440.png" width="780" alt="Before: fluid edge-to-edge deck"></td><td><img src="assets/after/market-wide-capped.png" width="780" alt="After: capped content column"></td></tr>
</table>

- **Implementation:** `--stage-max-width: 1920px` scoped to `[data-desktop-density]`/≥1280px in `index.css` + `Screen` root; percentage split maths unaffected; gutters use app background. Geometry tests at 1280/1440/1920/2560.
- **Acceptance:** no text row exceeds its cap at 2560px; 1920 fills; 1280 never clips (360px command-pane min intact).

### S5 (P1) — Density tokens for rows, cards, HUD (Q7/Q8)

> **As a** desktop player, **I want** true desktop density everywhere (not just buttons),
> one-line HUD with stats shown once, and dense suggested at ≥1920px, **so that** I see
> 2–3× more state per screen.

<table>
<tr><th>Before — phone slabs stretched (market rows)</th><th>After — dense table rows, 26px/30px tiers honoured</th></tr>
<tr><td><img src="assets/before/spaceport-market-1440.png" width="780" alt="Before: stretched trade rows"></td><td><img src="assets/after/market-wide-capped.png" width="780" alt="After: dense wide table"></td></tr>
</table>

- **Implementation:** extend existing token block (`--density-row-h`, `--density-card-pad`) in `index.css`; apply in cargo list, `MiningElementRow`, `TradeRow`, contract cards; HUD prioritisation in `TopHudBar` (overflow → `DesktopSettings` “…”); remove screen badges that duplicate HUD values. Default-density rule (Q7) in `parseDesktopPrefs`: ≥1920px first-run defaults to dense, stored choice wins after.
- **Mobile guard:** all selectors scoped to `[data-desktop-density]` (deck-only attribute).
- **Acceptance:** ≥8 cargo rows visible at 1440×900 compact; HUD one line at 1280/1440/1920; mobile geometry unchanged.

### S6 (P1) — StarBot as a docked panel (Q5, redesigned from v1’s overlay)

> **As a** VoiceOver/desktop player using StarBot as co-pilot, **I want** StarBot docked as a
> persistent right panel I can collapse but never lose, **so that** agent help is always
> present on desktop and one action away at every width (Q2).

<table>
<tr><th>Before — StarBot buried as a console tab under an always-open console</th><th>After — ④ StarBot docked right column; console strip below command pane</th></tr>
<tr><td><img src="assets/before/landed-mining-1440.png" width="780" alt="Before: StarBot as console tab"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: StarBot docked panel"></td></tr>
</table>

- **Design per Q5+Q2:** at ≥1440px StarBot is a ~340–380px docked column beside the command pane (console loses its chat tab **on desktop only**); it collapses to a slim summon strip (click/`Ctrl+K` ask box, S13) and auto-collapses inside the focus stage while staying summonable. At 1280–1439px it falls back to a console tab (reachable, Q2) rather than a squeezed column. “View on map” keeps the existing `onViewOnMap → openStarChart` wiring. Keep-mounted while collapsed so session/scroll/draft survive; manage `inert`/focus-return carefully — gate on VoiceOver device checks (StarBot accessibility goal), not axe alone.
- **Mobile guard:** phone drawer Chat tab byte-identical.
- **Acceptance:** dock/collapse/summon at both width tiers; focus returns to invoker on collapse; pending-confirmation badge visible while collapsed; typing in StarBot never triggers deck shortcuts (S7).

### S7 (P1) — Keyboard model (Q9)

> **As a** keyboard-first captain, **I want** the full loop mouse-free: `Space` tap,
> `Esc` unwind (sheet → focus → expanded panels), `[`/`]` console tabs, `1–4` map modes,
> `M` full-screen map, arrows in lists and on the map cursor, `?` help sheet.

<table>
<tr><th>Before — mouse-only deck, no shortcuts documented</th><th>After — shortcuts surfaced in-context (Space hint, kbd chips)</th></tr>
<tr><td><img src="assets/before/in-transit-1440.png" width="780" alt="Before: no keyboard affordances"></td><td><img src="assets/after/transit-theatre.png" width="780" alt="After: keyboard hints in stage"></td></tr>
</table>

- **Guardrails (the feature):** inactive in input/textarea/contentEditable and while StarBot has focus; native button activation wins over `Space` except on the focus stage (CTA focused on entry); `Esc` unwinds one layer. One hook `useDeckShortcuts.ts` (layout-only) + arrow support in elemental `ScrollableList`; `?` sheet inside existing `DesktopSettings`.
- **Acceptance:** plot→engage→tap→mine→cargo→undock completable keyboard-only (e2e); zero shortcuts fire while typing in StarBot (test modelled on `chat-keyboard.spec.ts`).

### S8 (P1) — One slim map toolbar

> **As a** captain reading the galaxy, **I want** a single ≤40px toolbar — modes segmented,
> zoom/fit grouped, full-screen last (`M`) — **so that** lanes start at the top of the pane.

<table>
<tr><th>Before — stacked header + Plan/Info + Route/Codex/Risk/Ports slabs</th><th>After — one toolbar row in the map header</th></tr>
<tr><td><img src="assets/before/user-supplied-mining-1920.png" width="780" alt="Before: stacked map chrome"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: slim map toolbar"></td></tr>
</table>

- **Implementation:** restyle/move `MapModeSwitcher` into `DesktopDeck`’s `MapHeader`; zoom cluster docked right; canvas state (`useStarMapViewport`) unchanged; mobile Nav keeps stacked tabs. Label-fade (`MAP_LABEL_MIN_ZOOM`) unaffected.
- **Acceptance:** total map chrome ≤40px desktop; all modes one click / one key (`1–4`).

### S9 (P2) — Wide tables for market, job board, cargo (Q12)

> **As a** trader, **I want** dense tables (sticky header, aligned columns, search +
> held-only) inside the capped stage, **so that** the wide screen works like a spreadsheet.

<table>
<tr><th>Before — contract cards stretched to column width</th><th>After — search/filter row + aligned table + keyboard row movement</th></tr>
<tr><td><img src="assets/before/spaceport-job-board-1440.png" width="780" alt="Before: stretched contract cards"></td><td><img src="assets/after/market-wide-capped.png" width="780" alt="After: wide table concept"></td></tr>
</table>

- **Implementation:** desktop grid variant of elemental `TradeRow`/contract cards; search + held-only now (Q12), sorting deferred to a future elemental sorter primitive (story first, per repo rule).
- **Acceptance:** ≥10 market rows at 1440×900; identical prices/actions (engine untouched, existing market tests green).

### S10 (P2) — Hover one-liner + pinned system card (Q10)

> **As a** captain choosing between Hertz and Kepler, **I want** a hover one-liner
> (LY/EN/safety/unexplored) and a click-pinned full card, **so that** decisions stop
> requiring click-and-back-out.

<table>
<tr><th>Before — no preview; click to commit</th><th>After — hover one-liner bottom-left of map</th></tr>
<tr><td><img src="assets/before/star-system-hub-1440.png" width="780" alt="Before: no hover preview"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: hover preview card"></td></tr>
</table>

- **Implementation:** preview/pin card in map pane consuming existing `buildKnownMapView` data; fog-of-war respected; keyboard-focus parity via S7 map cursor.
- **Acceptance:** ≤100ms appearance, never covers the hovered node, `Esc` unpins, no canvas remount.

### S11 (P2) — Truthful Storybook desktop fixtures (Q13: late-game only)

> **As a** reviewer, **I want** desktop stories seeded with late-game states (route in
> flight, Boltzmann mining, full cargo) rendering the real map, **so that** desktop UX is
> reviewable and regression-tested where players actually live.

<table>
<tr><th>Before — seeded with sparse data: blank map pane</th><th>After — late-game fixture: live lanes, route, docked StarBot</th></tr>
<tr><td><img src="assets/before/desktop-deck-1440.png" width="780" alt="Before: blank map in stories"></td><td><img src="assets/after/hub-split-collapsed-route.png" width="780" alt="After: seeded late-game deck concept"></td></tr>
</table>

- **Trade-off recorded:** Q13 chooses late-game only; early-game/onboarding desktop coverage is knowingly dropped (mobile stories still cover those screens at phone size). Seed via existing `explorationScenarios.ts` patterns; add deck variants per console tab + S1/S2/S3 states; extend `desktop-layout.spec.ts` geometry assertions.
- **Acceptance:** no blank map panes; every P0 story has a story + geometry test before its code lands.

### S12 (P3, rejected for now) — Permanent left icon rail

Rejected per Q6: the collapsed console strip (S1) plus docked-StarBot summon strip (S6)
cover summoning without a permanent 56px tax. Revisit only with usability evidence.

---

## Original ideas (S13–S22) — beyond the original brief

These were **not** in the tester complaints or v1. Each is sized to the existing architecture
or flags its one new primitive. Priorities are reviewer suggestions; none are confirmed.

### S13 (P1) — Command palette: `Ctrl+K` jump-to-anything

> **As a** desktop captain amid 118 elements and dozens of systems, **I want** one palette
> that jumps to a system, element, contract or cargo lot — or asks StarBot — **so that**
> navigation stops being scroll-and-hunt.

<table>
<tr><th>Before — hunt through market/board/cargo lists</th><th>After — ① fuzzy palette ② typed results with live numbers</th></tr>
<tr><td><img src="assets/before/spaceport-market-1440.png" width="780" alt="Before: list hunting"></td><td><img src="assets/after/command-palette.png" width="780" alt="After: command palette"></td></tr>
</table>

- **Why original:** Stellaris/endless-sky players live in search; nothing in the brief asked for it, but wide screens + 118 elements make list-scrolling the top hidden time tax.
- **Implementation:** new elemental `CommandPalette` (Radix dialog base already in `ui/`), data from existing view models (`knownMap`, cargo, contracts — fog-respecting), actions are existing dispatches/navigation only. Deck-only mount; `Ctrl+K` in S7’s hook, inactive while typing elsewhere (and toggles closed from StarBot).
- **Acceptance:** jump to Kepler/cargo/contract in ≤3 keystrokes; never reveals unrevealed systems/elements; `Esc` returns focus to invoker.

### S14 (P1) — One-click layout presets (Wide Map / Balanced / Focus / Trading)

> **As a** player switching between plotting, mining and trading, **I want** named presets
> in `DesktopSettings` that set split + console + route strip + StarBot dock atomically,
> **so that** arranging the deck stops being three draggers and a settings hunt.

- **Implementation:** presets are just named `DesktopPrefs` bundles applied through existing setters (`setSplitPercent`, `setDrawerHeight`, new collapse flags from S1/S2/S6) — zero new state machinery. “Focus” preset = S3 stage without a phase trigger.
- **Mobile guard:** settings popover is deck-only (`DesktopSettings`).
- **Acceptance:** each preset one click, remembered as current layout (Q11 global memory), double-click resets still available.

### S15 (P1) — Transit theatre: follow-cam PiP + route timeline + time cluster

> **As a** player in warp, **I want** the ship centred on a live map picture-in-picture, a
> timeline showing arrivals and contract deadlines ahead, and a 1×/2×/4× time cluster, **so
> that** transit becomes a watched journey with consequences visible — not a countdown number.

<table>
<tr><th>Before — “45 seconds” text in a column</th><th>After — ① stage timer ② time cluster ③ deadline timeline + follow-cam PiP</th></tr>
<tr><td><img src="assets/before/in-transit-1440.png" width="780" alt="Before: transit countdown"></td><td><img src="assets/after/transit-theatre.png" width="780" alt="After: transit theatre"></td></tr>
</table>

- **Implementation:** PiP reuses the single mounted canvas (second viewport same component is **not** allowed — render the existing `StarMapCanvas` with `followShip` centred once, shrunk in theatre; canvas identity preserved). Timeline markers from existing route/contract expiry data. Time cluster wires the already-existing-but-frozen `tickSpeedMultiplier` state in `App.tsx` (currently `useState(1)` with no setter exposed) — display/speed only, engine `TICK` semantics unchanged; cadence phases ignore speed (taps are the input).
- **Acceptance:** deadlines visible before they bite; speed switch never alters tap outcomes; theatre exits cleanly to S3/S2 layout.

### S16 (P2) — “Next event” chip + calm notification stack (replaces HelpBar takeovers)

> **As a** captain, **I want** one HUD chip cycling the next timed thing (probe arrival,
> contract expiry, cycle complete) and alerts as dismissible toasts, **so that** the help
> bar stops hijacking the action dock area during minigames.

- **Implementation:** derives from existing probe/contract alert view models already feeding `HelpBar` alerts; toasts are elemental `StatusBadge`-family, stacked top-right of map pane, auto-expire non-critical, never during `PIRATE_*` (queue them).
- **Acceptance:** zero layout shift of action dock when alerts fire; pirate flow uninterrupted.

### S17 (P2) — Map camera bookmarks + keyboard map cursor

> **As a** keyboard captain, **I want** `Ctrl+1/2/3` to save/recall map cameras and arrows to
> move a visible system cursor (`Enter` = plan stop), **so that** route-plotting is fully
> keyboard-capable and multi-leg routes don’t need re-panning to each hop.

- **Implementation:** camera = existing `useStarMapViewport` state serialized into desktop prefs (layout-only); cursor rendering in `StarMapCanvas` layer; fog rules unchanged.
- **Acceptance:** plot a 3-hop route keyboard-only in e2e; bookmarks survive reload; cursor visible/focusable for VoiceOver order.

### S18 (P2) — Drag-reorder itinerary legs in the expanded route strip

> **As a** route planner, **I want** to drag itinerary rows to reorder hops (with live
> EN/LY recompute), **so that** fixing an itinerary isn’t remove-and-retap-everything.

- **Implementation:** drag handles on existing itinerary rows in S2’s expanded body; reorder dispatches existing route actions only (engine recomputes summary — UI shows, engine decides). Keyboard alternative: `Alt+↑/↓` on a focused row (S7).
- **Acceptance:** reorder updates totals instantly; illegal hops (unconnected) rejected by existing engine rules with existing error surface.

### S19 (P2) — Press-and-hold cadence + completion micro-feedback

> **As a** mining player on desktop, **I want** to hold mouse/`Space` for repeated taps and
> see/hear-free visual payoff when a unit completes (ring pulse, `+1 Lr` floater), **so that**
> 45-minute legendary cycles feel active instead of watched.

- **Implementation:** hold-to-repeat at the elemental `CadenceClickerButton` dispatching the **same** `TIME_SKIP_CLICK` actions (engine cadence rules untouched — combo tiers still engine/UI-shared exactly as today); floaters are CSS-only, `prefers-reduced-motion` disables both pulse mechanisms. No audio assets added.
- **Acceptance:** hold rate never exceeds today’s per-tap engine effect; reduced-motion respected; mobile tap behaviour unchanged (hold is additive).

### S20 (P2) — Cargo hold pane: grouped by rarity/value with “sell junk” (at spaceport)

> **As a** miner with 300 units across 20 elements, **I want** the hold grouped by rarity and
> total value, with one-click sell-all-common **while docked**, **so that** the console tab
> answers “what’s my hold worth?” at a glance.

- **Implementation:** grouping is presentation over existing cargo record; sell-junk composes existing sell dispatches for the grouped symbols **only** when a market is open (button absent elsewhere — no new economy rules).
- **Acceptance:** totals match market math exactly (existing tests); mobile Cargo tab unchanged.

### S21 (P2) — Text scaling + height-adaptive density (accessibility originals)

> **As a** desktop player on a short window or with ageing eyes, **I want** text scale
> (100/112/125%) in DesktopSettings and auto-dense below ~700px window height, **so that**
> legibility is my choice, not a breakpoint accident.

- **Implementation:** one CSS variable `--desktop-text-scale` on the deck root scaling the density token rem base; height rule inside existing density media block. Pure CSS, deck-scoped.
- **Acceptance:** 125% at 1280×800 still fits HUD one-line or wraps gracefully; e2e geometry at both scales; mobile root font untouched.

### S22 (P2) — Profit-heat lanes: scanned-market price deltas tinted on the map

> **As a** trader, **I want** lanes tinted by best known profit-per-LY between scanned
> systems, **so that** the map itself shows where the money is (Endless Sky trading view).

- **Implementation:** tints read only already-known market data (scanned systems — fog of war preserved, unknown = neutral); computed in `lib/` from existing market view models, rendered as a `StarMapCanvas` layer toggle beside Risk/Codex modes (S8 toolbar).
- **Acceptance:** unscanned systems leak no prices (test); tint toggle off restores today’s lanes exactly; no engine change.

### Also considered, parked

- **Pop-out/undock StarBot to a second window** — PWA window APIs are inconsistent (especially iOS-adjacent); parked until desktop-only demand exists.
- **Edge-hover peek** for console — undiscoverable and fights Q11 predictability; parked.
- **Moons-over-map “picture-in-picture system view”** beyond S15’s follow-cam — too much canvas machinery for the gain.

---

## Target composition

```mermaid
flowchart LR
  HUD["TopHudBar — one line + Next-event chip (S16)"]
  HUD --> DECK["DesktopDeck ≥1280 · capped 1920 centred (S4)"]
  DECK --> MAP["Map pane — slim toolbar (S8), canvas mounted once"]
  DECK --> CMD["Command pane — active screen"]
  DECK --> SB["StarBot DOCKED panel (S6)<br/>≥1440 column · <1440 console tab · collapsible"]
  MAP --> STRIP["RouteStrip ≤52px (S2)"]
  CMD --> CON["Console — collapsible strip (S1)"]
  DECK -.-> FOCUS["Focus stage (S3) auto-entered<br/>minigame ≥60% · panels → summaries"]
  DECK -.-> PAL["Ctrl+K palette (S13)"]
  FOCUS -->|Esc / phase exit| DECK
```

## Measurement targets

| Metric                           | Today                    | Target                                                 |
| -------------------------------- | ------------------------ | ------------------------------------------------------ |
| Console when unused              | 280px default, min 120px | ≤36px collapsed, persisted                             |
| Route planner when not plotting  | ~380px at 1080p          | ≤52px strip                                            |
| Map chrome above first lane      | ~110px stacked           | ≤40px single toolbar                                   |
| Minigame stage width at 1440×900 | ~600px column card       | ≥60% of window (~860px)                                |
| Longest text row at 2560px       | stretched, uncapped      | stage ≤1920px; tables ≤1100px                          |
| HUD                              | stats duplicated below   | one line, stats once, + next-event chip                |
| Cargo rows visible at 1440×900   | ~3                       | ≥8 compact, more dense                                 |
| StarBot reach                    | buried console tab       | docked ≥1440px / 1-click tab <1440px / in-stage summon |
| Keyboard-only route plot         | impossible               | full loop (S7+S17+S18)                                 |

## Rollout (one draft PR per step, checklist green each time)

1. **PR-1:** S11 fixtures (late-game) + S1 console collapse + S2 route strip.
2. **PR-2:** S4 stage cap + S5 density/HUD + S21 text scale.
3. **PR-3:** S7 keyboard + S3 focus stage (+ Q4 stage sheets).
4. **PR-4:** S6 docked StarBot (VoiceOver gate) + S8 map toolbar + S14 presets.
5. **PR-5:** S9 wide tables (search/held-only) + S10 hover/pin.
6. **PR-6 (originals):** S13 palette, S15 theatre, S16 next-event, S17 bookmarks/cursor, S18 drag-reorder, S19 hold-cadence, S20 cargo pane, S22 profit lanes — individually scoped, each behind its S11 story.

## Risks and gaps

- **R1 — Docked StarBot tax (Q5 trade-off):** a permanent ~360px column at ≥1440px competes with K14’s “minigame wins”. Mitigation is in S6: it collapses, auto-collapses in the focus stage, and demotes to a tab below 1440px (Q2). If testing shows the tax hurts, the fallback is v1’s overlay — recorded here so the decision is reversible with eyes open.
- **R2 — Canvas remount:** all collapse/focus changes must resize/hide, never unmount `StarMapCanvas` (existing “mounted once” invariant); e2e asserts canvas identity across toggles.
- **R3 — StarBot a11y:** keep-mounted collapsed chat + focus return is the hardest surface; gate PR-4 on real VoiceOver checks per the StarBot accessibility goal.
- **R4 — Shortcut collisions:** `Space`/`Ctrl+K` guardrails in S7/S13 are mandatory; pirate CTA focused on entry.
- **R5 — Late-game-only fixtures (Q13):** early-game desktop regressions become invisible in Storybook; mitigated partially by phone-size stories, accepted per owner decision.
- **R6 — Speed cluster (S15):** must not alter cadence outcomes; tread carefully around the existing frozen `tickSpeedMultiplier`.
- **Saves:** all new state is layout prefs in localStorage with tolerant parsing (`parseDesktopPrefs` pattern) — no save schema or engine change, headless bot unaffected.
- **No telemetry in-repo** backs “route rarely used”; S18/S22/S20 should be validated by playtest after PR-6 slices, not assumed.
