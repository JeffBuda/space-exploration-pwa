# Desktop Layout UX Review — Prioritized Suggestions

Status: **Proposal for review.** No screen code changes are made by this document.
Decisions marked ✅ were confirmed with the product owner on 2026-12-11 (see
[Confirmed decisions](#confirmed-decisions)). Everything else is a recommendation, and
[Open questions](#open-questions-q1) lists what still needs an answer before implementation.
“After” images are wireframe concepts rendered for this review, **not** implemented screens.

## How to read this document

- **Before** screenshots are real: Storybook desktop stories captured at 1440×900
  (`01-Screens/Screen (Desktop)`), plus the owner-supplied live-game screenshot at ~1920px.
  Assets live in [`assets/before/`](assets/before/) — a deliberate, owner-approved exception
  to the repo rule that PR screenshots are never committed (this document _is_ the deliverable).
- **After** screenshots are annotated wireframes in [`assets/after/`](assets/after/).
  Orange numbered badges (①②③…) are explained in the story text under each image.
- Every suggestion is written as a **user story** with acceptance criteria, the existing React
  files it touches, and an explicit **Mobile (iOS) guard**: the proof that the change cannot
  regress the phone layout, which is a hard requirement.
- Priorities: **P0** = do first (directly fixes the reported pain), **P1** = next,
  **P2** = valuable polish, **P3** = only if the open questions resolve that way.

## Evidence: what testers reported, measured

The deck today (`src/components/layout/Screen.tsx`, `DesktopDeck.tsx`,
`DockedConsoleTabs.tsx`) at ≥1280px is: TopHudBar → map pane (default 58%, draggable split,
`MIN 35% / MAX 75%`) + command pane (active screen, help bar, action dock) → docked console
that is **always open** (min 120px, default 280px, max 640px, gripper-drag only, no
click-to-collapse). The route planner sits permanently under the map inside the Nav tab.

| #   | Reported problem                                                        | Measured in captures                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Elements overly large, spread out at desktop widths                     | At ~1920px the live screenshot’s cargo rows, itinerary rows and map-mode tabs are 44–56px tall slabs with wide internal gaps; content stretches edge-to-edge with no max-width, so a “row” meant for a 430px phone column spans ~700px in the console column.                                              |
| 2   | Slider panels do not support click-to-collapse                          | `DockedConsoleTabs` (min 120px / default 280px) and the route planner have drag splitters (`DrawerGripper`, `SplitDivider`) but **no collapse toggle**. The console therefore taxes ≥31% of a 900px-high window forever; the route planner taxes the map forever.                                          |
| 3   | Nav route list eats screen real estate, rarely used                     | Live screenshot: `Plan/Info` + `Route/Codex/Risk/Ports` tabs + `ORIGIN / ROUTE ENERGY / TOTAL TRANSIT` + itinerary rows + `Launch Probe` + `Clear / Set course` ≈ **380px (~35%) of the 1080px-high map pane**. In Storybook it is ~136px at 900px high and still pure overhead when the player is mining. |
| 4   | Minigames are not the primary focus when active                         | Mining/transit/scan/pirate cards render inside the right-hand command column (~42% width) stacked over help bar + action dock + console. In the live screenshot the extraction ring is ~180px in a ~620px column while the irrelevant map+route list occupy the majority of the screen.                    |
| 5   | (Found during this review) Storybook desktop stories don’t show the map | All ten 1440×900 captures below show an **empty black map pane**: the stories pass sparse `drawerData`, so the canvas has no nodes to draw. Desktop review in Storybook is currently judging a layout whose main pane is blank.                                                                            |

### Before — live game, mining at ~1920px (owner-supplied)

![Before: live mining screen at desktop width](assets/before/user-supplied-mining-1920.png)

What to notice: the extraction ring (the actual game) is small and top-right; the route
planner (bottom-left, ~35% of height) and the always-open Cargo console (bottom-right)
consume the screen; every row is a tall slab.

### Before — Storybook desktop captures (1440×900)

![Before: LandedMining story, empty map pane](assets/before/landed-mining-1440.png)
![Before: StarSystemHub story, empty map pane](assets/before/star-system-hub-1440.png)
![Before: SpaceportMarket story](assets/before/spaceport-market-1440.png)
![Before: InTransit story](assets/before/in-transit-1440.png)

![Before: SpaceportJobBoard story](assets/before/spaceport-job-board-1440.png)
![Before: OrbitingBodyAndScanning story](assets/before/orbiting-scanning-1440.png)
![Before: PirateEncounter story](assets/before/pirate-encounter-1440.png)
![Before: DesktopDeck story](assets/before/desktop-deck-1440.png)

## Confirmed decisions

| #   | Decision                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ✅1 | **Active minigames get a full-stage focus mode**: map + console collapse to slim rails, the minigame takes the centre stage, Esc/button restores the deck.   |
| ✅2 | **1920×1080 / ultrawide is the primary design target** (1280×800 remains the deck breakpoint and must not break — see risk R1).                              |
| ✅3 | **Route planner becomes a collapsed strip** under the map (“Route to Sol · 20 EN · 4 hops · Engage warp”); clicking it expands the itinerary in place.       |
| ✅4 | **StarBot becomes a closable overlay** summoned on demand (right-side sheet over the map), instead of a permanently-open console tab.                        |
| ✅5 | **Beyond ~1920px the stage is capped and centred**; side gutters are ambient, rows never stretch past readable length.                                       |
| ✅6 | **Keyboard shortcuts are in scope** (Space = primary tap, Esc = exit focus/close overlay, list arrows, `[`/`]` console tabs), with StarBot-input guardrails. |
| ✅7 | **Before/after PNGs are committed** under `docs/desktop-ux-review/assets/` for this document.                                                                |
| ✅8 | **The ≥1280px deck breakpoint stays.** The <1280px iOS column, its 44px targets and the iOS keyboard-gap work are untouched.                                 |

## Design principles (desktop 4X patterns adopted)

Borrowed from _Endless Sky_ (single-glance map, minimal chrome, keyboard-first) and
_Stellaris_ (top resource bar, collapsible bottom panel, detail panels as overlays,
outliner-style slim rails, paused-map thinking):

1. **The map is the game’s home screen; everything else is summoned.** Panels overlay or
   collapse — they never permanently tax the map or the active minigame.
2. **One primary action per state, at stage scale.** When a cadence minigame is active its
   timer/meter and its CTA are the largest things on screen; context (route, cargo) shrinks
   to one-line summaries.
3. **Nothing stretches past reading length.** Stage capped (`--stage-max-width`), list/table
   content capped (~1100px), centred. Width beyond the cap becomes gutter, not longer rows.
4. **Density is a platform property, not a per-screen accident.** Desktop controls already
   shrink to 30px/26px via `[data-desktop-density]` in `src/index.css`; extend that token
   system to rows/cards instead of inventing sizes per screen. Mobile keeps 44px targets.
5. **Every panel collapses by click _and_ keyboard; every splitter double-click resets**
   (the existing `SplitDivider`/`DrawerGripper` convention). Collapse state is layout-only
   preference (`useDesktopPrefs` → localStorage), never engine/game state.
6. **Hover is free information on desktop.** Node/system hover previews and tooltips answer
   “what is that?” without a click or a screen change (Endless Sky map behaviour).
7. **Engine-first is preserved.** All of this is shell/layout state derived from the existing
   `gamePhase`. No timers, randomness or outcomes move into components; the headless endgame
   bot is unaffected. The star map stays **mounted once** (`Screen.tsx` renders
   `renderPanel('nav', …)` into the deck) — collapsing panels must change height/visibility,
   never unmount the map.

## Screen-by-screen audit (every desktop Storybook screen)

Storybook desktop coverage today: `01-Screens/Screen (Desktop)` re-exports the 14 mobile
stories at `desktop1440`, `01-Screens/Desktop Deck` (1280/1440/dense variants),
`01-Screens/Spaceport Job Board (Desktop)` (6 variants). Drawer tabs
(`02-Bottom-Drawer/*`), `StarMapCanvas/Zoom/Transit`, `TopHudBar` and the elemental stories
are component-level (phone-framed by default) and have no deck-level desktop variant — itself
a finding (story **S11**).

| Screen (desktop story)                   | Verdict                                            | Primary desktop defect → story                                                                      |
| ---------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Desktop Deck 1440×900 / 1280×800 / dense | Structure sound, chrome heavy                      | No stage cap; console + route always tax height → S1, S2, S4                                        |
| StarSystemHub                            | Map pane wasted (blank in stories)                 | Route planner permanent; orbit list rows full-width slabs → S2, S5                                  |
| SpaceportWelcome                         | Acceptable skeleton                                | Same permanent taxes; welcome card stretches → S1, S4                                               |
| SpaceportJobBoard (+6 desktop variants)  | List reads well, wastes width                      | Contract cards are phone-column cards stretched to column width; no table density, sort/filter → S9 |
| SpaceportMarket                          | TradeRow is the right primitive, wrong container   | Rows stretch edge-to-edge; bid/ask/buy/sell float apart at 1920px → S4, S9                          |
| InTransit                                | Minigame sidelined                                 | Warp progress + countdown small in right column; map irrelevant mid-warp → S3                       |
| OrbitingBodyAndScanning                  | Minigame sidelined                                 | Scan CTA competes with static body list → S3                                                        |
| LandingApproachAndHazard                 | Modal-like content in a column                     | Hazard warning deserves stage focus + modal behaviour → S3 (focus)                                  |
| LandedMining                             | Worst offender (live screenshot)                   | Ring ~180px; element list full-width slabs; route+console dominate → S3, S5                         |
| PirateEncounter                          | Time-critical UI in a small card                   | Evasion meter + CTA at column scale during a timed event → S3                                       |
| PirateLoss / UnsafeRecovery              | Full-screen consequences, column presentation      | Should be stage-filling sheets, not cards → S3                                                      |
| InstallGate / WelcomeBriefing            | Pre-game gates in deck chrome                      | Map/console chrome on a gate screen is noise; centre the gate → S4                                  |
| CodexVictory                             | Modal over deck                                    | Fine as overlay; ensure deck behind is dimmed/collapsed → S6 pattern                                |
| BottomDrawer tabs as docked console      | Always-open, drag-only                             | No click-collapse; min 120px even when unused → S1                                                  |
| StarMapCanvas / Zoom / Transit (stories) | Canvas itself is desktop-capable                   | Map chrome (Plan/Info, Route/Codex/Risk/Ports, zoom) is phone-stacked slabs → S8                    |
| TopHudBar                                | Duplicated stats (HUD badges repeat screen badges) | Two rows of chips at 1920px; wraps instead of prioritising → S5                                     |

---

## Prioritized user stories

### S1 (P0) — Click-to-collapse docked console

> **As a** desktop captain mid-route, **I want** to collapse the bottom console to its tab
> bar with one click (or `[`/`]` + Esc), **so that** the active screen and map get the full
> window height back and the panel only exists when I summon it.

- **Before:** console is pinned open at ≥120px (default 280px ≈ 31% of a 900px window);
  only recovery is dragging the gripper down to 120px. Live screenshot: Cargo console shows
  two rows and empty space.
- **After:** clicking the active tab (or a chevron on the tab bar) collapses the console to
  its ~32px tab strip; clicking any tab reopens it at the last height. Badges (unread log,
  contract alerts) stay visible on the strip while collapsed.
- **Implementation (existing architecture):** extend `DockedConsoleTabs`
  (`src/components/layout/DockedConsoleTabs.tsx`) with a collapsed state owned by
  `useDesktopPrefs` (`src/lib/desktopPrefs.ts` + `src/hooks/useDesktopPrefs.ts`, same
  localStorage pattern as `drawerHeightPx`); render `height: collapsed ? 32px : heightPx`
  **without unmounting panels** (`hidden`/`invisible` + `aria-hidden` handling per panel, or
  keep Radix TabsContent mounted with `display:none` so StarBot/log scroll state survives).
  Gripper double-click already resets height — keep it. New component stays ≤60 lines aim;
  logic-free (pure prefs + props), per engine-first rules.
- **Mobile guard:** component is only mounted inside `DesktopDeck` (≥1280px); the mobile
  `BottomDrawer` path in `Screen.tsx` is untouched. Density CSS stays scoped to
  `[data-desktop-density]`.
- **Acceptance:** console collapses to ≤36px by click and keyboard; state persists across
  reload and across screens; map canvas never remounts (assert via e2e geometry test);
  StarBot draft/scroll survives collapse; `tests/e2e/desktop-layout.spec.ts` extended.

### S2 (P0) — Route planner as a collapsed strip under the map

> **As a** captain who plots once and flies trading/mining loops, **I want** the itinerary
> reduced to one line — “Route to Sol · 20 EN · 4 hops · 4 unexplored · **Engage warp**” —
> **so that** the map keeps 100% of its height until I explicitly expand the planner.

- **Before:** `NavTab` (`src/components/layout/drawer/NavTab.tsx`, fed to the deck via
  `renderPanel('nav', …)` in `drawerPanels.tsx`) permanently renders the mode tabs, the
  origin/energy/transit block, every itinerary hop row, probe panel and Clear/Set-course.
  ≈35% of map-pane height at 1080p (live screenshot).
- **After (wireframe ②, annotation ①③):**

![After: hub split with collapsed route strip](assets/after/hub-split-collapsed-route.png)

① one-line route strip replaces the planner block; ③ **Engage warp** stays visible without
expanding (plotting already happened on the map). Expanding opens the existing itinerary
list in place (max ~40vh, internally scrollable, same rows/elements), then collapses back.

- **Implementation:** split `NavTab` into `RouteStrip` (collapsed summary, built from the
  existing `computeRouteSummary` in `src/engine/routeEngine.ts` via the shell’s `summary`
  prop — no new engine reads in the component) + the existing itinerary body shown when
  expanded. Expanded/collapsed is desktop-prefs layout state; on mobile the Nav drawer tab
  keeps today’s full rendering (gate the strip behind the deck, e.g. a `variant="deck-strip"`
  prop from `ScreenBody` in `Screen.tsx`). Probe launch row moves inside the expanded body.
- **Mobile guard:** `BottomDrawer` Nav tab unchanged; deck-only branch is unreachable <1280px.
- **Acceptance:** collapsed strip ≤52px tall at all widths; map canvas gains ≥300px height
  at 1920×1080 vs today; Engage/Clear reachable in both states; itinerary expand/collapse is
  click + keyboard (`Enter` on strip, `Esc` collapses); route editing by tapping map nodes
  still works while collapsed (strip updates live).

### S3 (P0) — Minigame focus stage (full-stage when a minigame is active)

> **As a** player tapping “Tap to accelerate” against a 45-minute Lawrencium cycle,
> **I want** the extraction ring, remaining time, element choice and the tap target to fill
> the centre stage with the map and console collapsed to rails, **so that** the active
> minigame is unmistakably the primary focus.

- **Before:** mining/transit/scan/pirate content is a card in the ~42% command column
  (Storybook captures; live screenshot ring ≈180px). The map — irrelevant while landed —
  holds 58% of the width.
- **After (wireframe ①):**

![After: mining focus stage](assets/after/mining-focus-stage.png)

① slim icon rail replaces map+console (map stays mounted, just not visible);
② extraction ring becomes the stage centrepiece (~300px+, tabular `mm:ss` remaining);
③ element choice becomes horizontal chips (active element stays one click away);
④ route/console survive as collapsed summaries, summonable as overlays;
⑤ primary CTA + `Space` hint + combo readout directly under the ring.

- **Implementation:** layout-only shell state in `Screen.tsx`/`DesktopDeck.tsx`: a
  `focusStage` boolean in `useDesktopPrefs`, _suggested_ automatically when `gamePhase`
  ∈ {`LANDED_MINING`, `IN_TRANSIT`, scanning-orbit, `PIRATE_*`} (phases already exist in the
  engine union consumed by `App.tsx`) and dismissible via Esc, a “Split view” button
  (reusing the existing `mapFull` toggle pattern/intent in `DesktopDeck`), or leaving the
  phase. The stage reuses existing screen components (`MiningScreen`/`MiningCycle`,
  transit and pirate panels) at larger size — no new game logic, no duplicated timers.
  Map pane collapses via width/visibility, **never unmount** (canvas + viewport state are
  preserved; see principle 7). Auto-suggest vs auto-enter is **Q3** below.
- **Mobile guard:** deck-only; phone layout keeps today’s column + action dock verbatim.
  Causal tap targets stay via `CadenceClickerButton` elemental component (44px rule is a
  mobile rule; desktop stage CTA is larger, which is fine).
- **Acceptance:** entering `LANDED_MINING` on desktop shows the stage ≥60% of window width;
  `Space` fires the cadence tap only when no input/button has focus (S7); Esc restores the
  exact prior split/console state; pirate encounter never _requires_ Esc to act (CTA is the
  focused element on entry); no engine files touched.

### S4 (P0) — Cap and centre the stage at ultrawide widths

> **As a** player on a 2560px monitor, **I want** the deck centred at a readable maximum
> width with quiet gutters, **so that** cards and rows stop stretching into phone-columns
> stretched across half a metre of glass.

- **Before:** `Screen.tsx` root is `xl:max-w-none` — the deck is fluid edge-to-edge; at
  1920px+ every list row, card and badge strip becomes “overly large and spread out”.
- **After:** `--stage-max-width: 1920px` (confirm value, Q7) on the deck root at ≥1280px;
  gutters show the app background/ambient starfield. Inside the stage, prose/list content
  caps at ~1100px (`max-w-prose`-style token) while the map canvas may bleed to the stage
  edge (it is a canvas, not text).
- **Implementation:** single CSS change scoped under `[data-desktop-density]` /
  `@media (min-width:1280px)` in `src/index.css` + the `Screen` root class; split-percent
  maths in `desktopPrefs.ts` is percentage-based and unaffected. Geometry tests gain a
  2560px case asserting the cap and centred gutters.
- **Mobile guard:** <1280px root classes (`max-w-[430px]`, safe-area insets) untouched.
- **Acceptance:** at 2560×1080 no text row exceeds its cap; at 1920×1080 the stage fills
  the window; at 1280×800 nothing clips (command pane min-width 360px still honoured).

### S5 (P1) — Desktop density tokens for rows, cards and the HUD (not just buttons)

> **As a** desktop player, **I want** cargo rows, contract cards, badges and the HUD at true
> desktop density (compact rows, one-line HUD, no repeated stats), **so that** I see two to
> three times as much game state per screen without squinting.

- **Before:** density tokens shrink _buttons_ to 30/26px, but cards/rows still use phone
  padding/gaps (Storybook: element rows, `TradeRow`s, cargo list); the live screenshot shows
  ~52px cargo rows and duplicated stats (HUD “100/100” + screen badges repeating CR/EN).
- **After:** extend the existing token block (`--density-row-h`, `--density-card-pad`,
  `--density-gap`) and apply: cargo/element rows ~32px (dense) / 36px (compact), HUD as a
  single prioritised line (credits, energy+regen, leg, alerts; overflow into the existing
  `DesktopSettings` popover or a “…” menu), screen-level stat badges removed where the HUD
  already shows the value. `dense` becomes the _suggested_ default at ≥1920px (Q8).
- **Implementation:** pure CSS token + class changes inside existing components
  (`CargoHoldList`, `TopHudBar`, `MiningElementRow`, `TradeRow` desktop variant);
  components remain elemental compositions (`StatusBadge compact`, `ActionButton`).
  No `any`, no new deps; ESLint budgets unchanged.
- **Mobile guard:** every rule scoped to `[data-desktop-density]` (set only while the deck
  is mounted) — the <1280px stylesheet path is byte-identical.
- **Acceptance:** at 1440×900 compact, ≥8 cargo rows visible without scroll (vs ~3 today);
  HUD fits one line at 1280/1440/1920; mobile screenshots/geometry tests unchanged.

### S6 (P1) — StarBot as a closable overlay sheet

> **As a** VoiceOver/desktop player using StarBot as my co-pilot, **I want** StarBot to open
> as a focused overlay I can dismiss with Esc (returning focus to where I was), **so that**
> agent-like help is instant when summoned and costs zero screen when it isn’t.

- **Before:** StarBot is a tab inside the always-open console (S1’s 280px tax), competing
  with the minigame it is supposed to assist.
- **After (wireframe ②, annotation ④):** right-side sheet (~340–380px) over the map pane,
  reusing `ChatTab`/`ModalSheet` elemental patterns; “View on map” collapses the sheet and
  pans the map (existing `onViewOnMap` → `openStarChart` wiring in `App.tsx`); pending
  confirmations badge the rail/tab while closed. Sheet is non-modal-by-default on desktop
  (map remains clickable behind it where safe — Q5) but Esc always closes and restores focus.
- **Implementation:** new `StarBotSheet` layout component (≤60 lines) composing existing
  `ChatTab`; mounted in `DesktopDeck`’s command side, kept mounted-but-hidden while closed
  so the copilot session/scroll/draft survive (same keep-mounted rule as the map; manage
  `inert`/`aria-hidden` + Radix focus handling carefully — this is the accessibility-critical
  piece, test with VoiceOver per the StarBot accessibility goal). Opening from the console
  tab (S1) and from the HUD/rail both route to the same sheet state in desktop prefs/shell.
- **Mobile guard:** phone keeps the drawer Chat tab exactly as today; sheet is deck-only.
- **Acceptance:** Esc closes and focus returns to the invoking control; session state intact
  after 10 open/close cycles; axe checks pass; StarBot never steals `Space` while typing
  (S7 guardrail).

### S7 (P1) — Keyboard model for the deck

> **As a** keyboard-first desktop captain, **I want** `Space` to tap the active cadence CTA,
> `[`/`]` to switch console tabs, arrows to move in lists, and `Esc` to unwind
> overlay → focus stage → expanded panels, **so that** I can fly the whole loop without the
> mouse — like Endless Sky.

- **Rules (the guardrails _are_ the feature):** shortcuts are inactive while focus is in an
  input/textarea/contentEditable or while StarBot chat has focus (typing a message must never
  fire “Tap to accelerate”); `Space` is ignored when a button/link has focus (native activation
  wins) except on the focus stage where the CTA receives focus on entry; `Esc` unwinds one
  layer at a time. A `?` shortcuts sheet lives in the existing `DesktopSettings` popover.
- **Implementation:** one small hook (`src/hooks/useDeckShortcuts.ts`, layout-only, no engine
  imports beyond types) wired in `Screen.tsx`; list arrow-key support added to the elemental
  `ScrollableList`/`TradeRow` containers, not per-screen handlers. Document the table in the
  sheet + this doc.
- **Mobile guard:** hook mounts only when `isDeck` (≥1280px media query already in `Screen`).
- **Acceptance:** full loop (plot → engage → tap → mine → check cargo → undock) completable
  keyboard-only in e2e; no shortcut fires while typing in StarBot (regression test modelled
  on `tests/e2e/chat-keyboard.spec.ts`); visible focus ring on every shortcut target.

### S8 (P1) — One slim map toolbar (merge MapHeader + map mode tabs + zoom)

> **As a** captain reading the galaxy, **I want** a single 36px toolbar — map modes as a
> compact segmented control, fit/zoom grouped right, full-screen toggle last — **so that**
> the star lanes start at the top of the pane instead of after two stacked tab slabs.

- **Before (live screenshot):** `STAR MAP` header row, then `Plan | Info` pills, then a
  full-width `Route ★Codex ⚔Risk Ports` tab bar (~110px of chrome before the first lane),
  with zoom floating top-right inside the canvas.
- **After:** modes (`Route/Codex/Risk/Ports` + `Plan/Info`) become one segmented control in
  the existing `MapHeader` row of `DesktopDeck.tsx`; zoom controls dock into the same row’s
  right cluster. Map canvas gains the reclaimed height (stacks with S2’s gain).
- **Implementation:** move/`MapModeSwitcher` restyle; desktop-only via existing density tokens;
  canvas zoom state unchanged (`useStarMapViewport`). Mobile Nav tab keeps its stacked tabs.
- **Acceptance:** map chrome ≤40px total at desktop; all modes reachable in one click;
  `MAP_LABEL_MIN_ZOOM` label fading unaffected; zoom story (`StarMapZoom`) gains a toolbar
  variant.

### S9 (P2) — Wide tables for Market, Job Board and Cargo (inside the capped stage)

> **As a** trader comparing twelve contracts at once, **I want** market/contract/cargo lists
> as dense desktop tables (sticky header, aligned Bid/Ask/Held columns, search + “held only”
> filter), **so that** the 1920px stage works like a spreadsheet, not five phone cards.

- **Before:** `TradeRow` and contract cards stretch to column width (Storybook market/board
  captures); scanning Bid→Ask→Buy down a column means reading across ~600px per row.
- **After (wireframe ③):**

![After: capped wide market table](assets/after/market-wide-capped.png)

① search/filter row; ② aligned table reusing `TradeRow`’s cells as grid columns;
③ keyboard row movement (`↑`/`↓`, `B`/`S` per S7) with a persistent action footer.

- **Implementation:** desktop variant of existing elemental `TradeRow` (grid template token),
  sticky header via existing `ScrollableList`; content capped per S4. No new primitives
  needed unless a `DataTable` header cell is extracted to `src/components/elements/` with a
  Storybook story first (repo rule for new primitives).
- **Mobile guard:** tables are deck-only render branches; phone keeps stacked rows.
- **Acceptance:** ≥10 market rows visible at 1440×900 without scroll; buy/sell targets ≥24px
  tall at desktop density (pointer fine, not touch); identical prices/actions to today
  (engine untouched) verified by existing market tests.

### S10 (P2) — Hover previews on the star map

> **As a** captain deciding between Hertz and Kepler, **I want** hovering a star/lane to
> preview its system (bodies, safety, lane LY/EN, unexplored?) in a small card, **so that**
> route decisions stop requiring a click-and-back-out cycle.

- **Implementation:** pointer + keyboard-focus preview card anchored to the map pane,
  consuming data the canvas already has (`buildKnownMapView` in `src/lib/knownMap.ts`);
  click still selects/plans exactly as today. Desktop-only affordance (hover doesn’t exist
  on the iOS column; focus-preview parity comes free with S7).
- **Acceptance:** preview appears ≤100ms, never obscures the hovered node, dismisses on
  leave/Esc; no canvas remounts; fog-of-war respected (unrevealed systems preview as today’s
  unknown state).

### S11 (P2) — Make Storybook’s desktop stories tell the truth

> **As a** reviewer, **I want** every desktop story to render the real deck — seeded map,
> each console tab, focus stage, collapsed states — **so that** desktop UX can be reviewed
> and regression-tested in Storybook instead of from blank panes.

- **Before:** 1440×900 captures show an empty map pane (sparse `drawerData`); console tabs
  and the focus/collapsed states have no desktop stories at all.
- **Implementation:** seed `Screen.desktop.stories.tsx` with a realistic known-map fixture
  (reuse `explorationScenarios.ts` data); add deck variants per docked-console tab
  (Cargo/StarBot/Log/Game/Goals/Debug) and for S1/S2/S3 states, following the
  `DesktopDeck.stories.tsx` prefs-seeding pattern. Extend `tests/e2e/desktop-layout.spec.ts`
  geometry assertions (stage cap, collapse heights, focus-stage width).
- **Acceptance:** no desktop story renders a blank map; each P0 story above has a story +
  geometry test before its code lands (repo test-first expectation for layout contracts).

### S12 (P3) — Slim left icon rail (outliner-lite) — _only if Q6 says yes_

> **As a** player juggling map/cargo/log/contracts, **I want** a permanent 56px icon rail
> (map ▸ route strip, cargo, StarBot, log alerts, goals, settings) as the single summon
> surface, **so that** nothing else needs to stay open.

- This is the rail sketched in wireframe ①. It only earns its width if the console tab bar
  (S1 collapsed state) feels undiscoverable in testing; otherwise the collapsed tab strip
  already does this job. Prototype behind S11 stories; do not build on spec.

---

## Target desktop composition (all P0/P1 landed)

```mermaid
flowchart LR
  HUD["TopHudBar — one line: title · CR · EN · leg · alerts"]
  HUD --> DECK["DesktopDeck ≥1280px · stage capped 1920px, centred"]
  DECK --> MAP["Map pane — slim toolbar S8<br/>canvas mounted once"]
  DECK --> CMD["Command pane — active screen"]
  MAP --> STRIP["RouteStrip collapsed S2<br/>click expands itinerary"]
  CMD --> DOCK["Action dock — primary CTA"]
  CMD --> CON["Docked console —<br/>collapsible to tab bar S1"]
  DECK -.-> SB["StarBot overlay sheet S6<br/>Esc closes, focus restored"]
  DECK -.-> FOCUS["Focus stage S3<br/>minigame ≥60% width<br/>map/console → rails"]
  FOCUS -->|Esc / phase exit| DECK
  SB -->|View on map| MAP
```

State flow for the focus stage (layout-only; engine phases unchanged):

```mermaid
stateDiagram-v2
  [*] --> SplitDeck
  SplitDeck --> FocusStage: gamePhase in {LANDED_MINING, IN_TRANSIT, scanning, PIRATE_*}<br/>(auto-suggested, Q3)
  FocusStage --> SplitDeck: Esc / Split-view button / phase exit
  SplitDeck --> StarBotSheet: summon (rail/tab/HUD)
  StarBotSheet --> SplitDeck: Esc (focus restored)
  FocusStage --> StarBotSheet: summon (sheet over stage rail)
  StarBotSheet --> FocusStage: Esc
```

## Measurement targets (verify before/after)

| Metric                                                 | Today (measured)                   | Target                                                              |
| ------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------- |
| Console height when “unused”                           | 120px min / 280px default          | ≤36px collapsed (persisted)                                         |
| Route planner height when not plotting                 | ~136px (900p) / ~380px (1080p)     | ≤52px strip                                                         |
| Map-pane chrome above first lane                       | ~110px stacked tabs                | ≤40px single toolbar                                                |
| Minigame (“Tap to accelerate”) stage width at 1440×900 | ~600px column card                 | ≥60% of window (~860px), CTA ≥48px tall                             |
| Longest text row at 2560px wide                        | ~700px+ stretched rows             | ≤1100px table cap; stage ≤1920px centred                            |
| HUD height                                             | 1 line, but stats duplicated below | 1 line, stats shown once                                            |
| Cargo rows visible at 1440×900 (compact)               | ~3                                 | ≥8                                                                  |
| Desktop pointer targets                                | 30px buttons, 44px+ rows mixed     | 26–36px controls (density) / ≥24px min — **desktop only**           |
| Clicks to check route / cargo mid-minigame             | Switch to map pane / read console  | 0 (strip summary + focus-stage rail summaries) / 1 (summon overlay) |

## Suggested rollout (each step = one draft PR, checklist green)

1. **PR-1 (S1+S2):** collapsible console + route strip. Pure `DesktopDeck`/`NavTab`/
   `desktopPrefs` work; highest height-reclaim per line changed. Includes S11 seed stories.
2. **PR-2 (S4+S5):** stage cap + density tokens for rows/HUD. CSS-scoped; geometry tests at
   1280/1440/1920/2560.
3. **PR-3 (S3+S7):** focus stage + keyboard model (S7 guardrails before S3 ships, so `Space`
   is safe on day one).
4. **PR-4 (S6+S8):** StarBot overlay + single map toolbar (both consume the S1 collapsed
   console; StarBot a11y review gate).
5. **PR-5 (S9+S10, optional S12 behind stories):** wide tables, hover previews.

## Risks and gaps

- **R1 — Ultrawide-first vs 1280×800 laptops.** ✅2 optimises for ≥1920px, but the deck still
  triggers at 1280px where S3’s rails + S6’s sheet could crowd the 360px-minimum command
  pane. Mitigation: every PR tests 1280×800 geometry; if 1280 must degrade, collapse rails
  _disable_ (not shrink) below 1440px. Needs owner confirmation (Q2).
- **R2 — Canvas remount.** Collapsing panes by conditional rendering would remount
  `StarMapCanvas` (viewport/zoom loss, against the “mounted once” invariant in `Screen.tsx`).
  All proposals use height/visibility; e2e must assert canvas identity across toggles.
- **R3 — StarBot overlay accessibility.** A keep-mounted hidden chat + focus restore is the
  hardest a11y surface here (VoiceOver, `inert`, Radix). Gate PR-4 on the StarBot
  accessibility program’s device checks, not just axe.
- **R4 — `Space` conflicts.** Cadence tapping on `Space` collides with focused buttons and
  with StarBot typing; S7’s guardrails (ignore in inputs, native activation wins) are
  mandatory, and pirate/mining CTAs must define their focused state explicitly.
- **R5 — In-progress saves.** All state here is layout prefs in localStorage
  (`space-exploration:desktop-prefs`); no save-game schema change, no engine change, so
  existing saves and the headless endgame bot are unaffected. New pref fields must parse
  tolerantly (existing `parseDesktopPrefs` pattern).
- **Gap — no usage telemetry exists** in-repo to confirm “route list rarely used” beyond
  tester reports; S12 (icon rail) in particular should not be built without either
  telemetry or the Q6 answer.

## Open questions

Confirmed decisions are above; these remain genuinely open and block the noted stories:

- **Q1.** Stage cap value: is 1920px the right `--stage-max-width`, or should 1080p fill
  edge-to-edge with only ≥2560px capped? (S4)
- **Q2.** At 1280–1439px, may focus-stage rails and the StarBot sheet disable themselves
  (falling back to S1/S2 behaviour) to protect the 360px command pane? (R1, S3, S6)
- **Q3.** Focus stage: auto-_enter_ on entering a minigame phase, or auto-_suggest_ (one-click
  / `F` key) with the deck remembered? Auto-enter is assumed in wireframe ①. (S3)
- **Q4.** Which phases trigger the focus stage — mining + transit + scanning + pirate
  encounter as sketched, or also `LandingApproachAndHazard`? Should `PIRATE_LOSS` /
  `UNSAFE_RECOVERY` be stage-filling sheets or modals over the deck? (S3)
- **Q5.** StarBot sheet: modal (map inert behind it) or non-modal overlay (map stays
  clickable)? Non-modal is sketched; modal is safer for VoiceOver. (S6)
- **Q6.** Is a permanent left icon rail (S12) wanted, or is the collapsed console tab strip
  (S1) discovery enough? Any usage data (even anecdotal counts) behind “route list rarely
  used” that should reprioritise S2 vs S9?
- **Q7.** Density default: should `dense` become the default at ≥1920px (with `compact`
  opt-in), or stay opt-in everywhere? (S5)
- **Q8.** Are 26px (dense) targets acceptable as the desktop floor, or is 30px the minimum
  you want for mouse users with motor impairments? (S5, S9)
- **Q9.** Keyboard scope creep check: is `[`/`]` for console tabs + `?` help sheet the right
  set, or do you also want number-key map modes (1–4) and `M` for full-screen map? (S7, S8)
- **Q10.** Hover previews (S10): full system card on hover, or only lane/system one-liners?
  Should hover _pin_ on click for touchpad users?
- **Q11.** Should collapsed-panel state be remembered **per phase** (e.g. console closed
  while mining, open while docked) or one global layout? Per-phase is nicer; global is
  simpler and more predictable. (S1, S3)
- **Q12.** Market/job-board wide tables (S9): is a search field + rarity filter wanted now,
  or is density alone enough until the element count grows? Does the board need sort
  (reward/deadline/distance)?
- **Q13.** Storybook fidelity (S11): may desktop stories seed a mid-game known-map fixture
  (late-game route in flight, as in your screenshot), or keep early-game Sol defaults?
- **Q14.** Anything in this document that must explicitly _not_ ship (e.g. you may love the
  always-visible Cargo console as a glanceable “hold status”)? Which single screen, if any,
  should the deck optimise for above all others?

---
