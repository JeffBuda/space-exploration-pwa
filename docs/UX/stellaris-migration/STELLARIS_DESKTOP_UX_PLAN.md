# Making the Desktop Layout Feel Like Stellaris — Without Touching iPhone

**Status:** Decisions recorded 2026-12-11 (see §5 decision log — every Q1–Q28 was asked and answered). No code changes in this document; implementation follows the order in Q28.
**Scope:** Desktop layout/behaviour only (≥1280px). The iPhone 16 layout must not regress — see the non-regression contract in Story P0-1.
**Method:** Engine and shell read first; current desktop state captured from the built app at 1440×900 / 1280×800 / 393×852 for every game phase; Storybook built and its desktop stories reviewed (`01-Screens/Desktop Deck`, `01-Screens/Screen (Desktop)`); Stellaris anatomy distilled from [interfaceingame.com/games/stellaris](https://interfaceingame.com/games/stellaris/) and from the game's well-known Paradox UI patterns. Proposed screens are wireframe-grade mockups (HTML/CSS at 1440×900), paired side-by-side with real captures.

> **How to read this doc:** §2 is the evidence (what we have now, what Stellaris does). §3 is the priority-ordered user stories. §5 is the questions — **nothing in §3 should be built until the ❓ questions it references are answered.** Each question has a recommendation so you can accept/reject quickly.

---

## 1. What game are we actually reskinning? (engine scope)

Stellaris is an empire-management 4X: dozens of planets, fleets, resources with monthly balances, time controls (pause / fast-forward), an outliner, and a galaxy map. **Our game is a single-ship exploration loop.** Borrowing Stellaris _chrome_ (bars, panels, windows, outliner) works; borrowing its _systems_ (empire, fleets, colonies) does not exist here and must not be faked. The mapping below is the honest scope boundary.

### 1.1 State machine (`src/engine/gameStateMachine.types.ts`, `phaseTraits.ts`)

11 phases: `INSTALL_GATE`, `STAR_SYSTEM_HUB`, `SPACEPORT_WELCOME`, `SPACEPORT_MARKET`, `SPACEPORT_JOB_BOARD`, `IN_TRANSIT`, `PIRATE_LOSS`, `ORBITING_BODY`, `MINIGAME`, `LANDED_MINING`, `CODEX_VICTORY`. Phase traits that a desktop layout can key off **without inventing engine flags**:

| Trait             | True for                                                         | Layout implication                   |
| ----------------- | ---------------------------------------------------------------- | ------------------------------------ |
| `routeLocked`     | `INSTALL_GATE`, `PIRATE_LOSS`, `CODEX_VICTORY`, most `MINIGAME`s | Focus mode: map/outliner yield       |
| `onBody`          | `ORBITING_BODY`, `LANDED_MINING`, body minigames                 | Body inspector is the primary window |
| `inTransitFamily` | `IN_TRANSIT`, `PIRATE_LOSS`                                      | Transit clock/ETA is primary         |
| `cadence: TIMED`  | `IN_TRANSIT`, `LANDED_MINING`, timed minigames                   | A live clock must stay visible       |

### 1.2 Resources and objects that exist (and their Stellaris analogue)

| Ours                                                                                                                                | Stellaris analogue                   | Notes                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------- |
| `credits`                                                                                                                           | Energy credits                       | Only currency. No monthly balance — show regen only for energy |
| `currentEnergy / maxEnergy` + solar regen (+1.0/min)                                                                                | Energy (stockpile)                   | `+x/min` is our only "balance"                                 |
| `cargo` (element stacks)                                                                                                            | Strategic resources / stockpile      | Hold list exists (`CargoTab`)                                  |
| `activeContracts` (max 4, deposit + deadline)                                                                                       | Situation Log entries                | Deadline/deposit = alert-worthy                                |
| `activeProbes` + held probes                                                                                                        | Fleets (one ship each)               | Closest thing to a fleet list                                  |
| `activeRoute` + `routeSlots['saved-course']`                                                                                        | Fleet movement orders                | One plotted course, one slot                                   |
| `revealedNodeIds` / `scannedSystemIds` / pirate & clear lanes                                                                       | Galaxy fog of war / surveyed systems | Outliner "known systems" list                                  |
| `universeBodies` per system (`Safe`/`Unsafe`, hints, minable elements)                                                              | Planets in a system                  | No colonisation — bodies are visited, not owned                |
| `discoveredElementIds` (118 = victory)                                                                                              | Research/codex progress              | Progress-to-goal, not tech tree                                |
| 7 minigames: Signal Jammer, Mining Probe Lander, Orbital Planet Scanr, Cargo Snag, Core Ignition, Password Haxr, Soldiering Circuit | Timed events / crisis minigames      | Full-screen focus moments                                      |

**Does not exist (Stellaris features we must not imply):** an empire with multiple planets/colonies, fleets/ships beyond probes, population, buildings, districts, tech tree, traditions, diplomacy, wars, sectors, pause/speed time controls (the tick is real-time; `TIME_SKIP_CLICK` is a tap-to-accelerate clicker, not a speed setting), trade routes between owned worlds, starbases. Any story that silently assumes one of these is flagged ❓.

### 1.3 Current desktop shell (what exists today)

- Breakpoint: desktop deck at **≥1280px** (`Screen.tsx:64`, `DESKTOP_DECK_QUERY`); below that the phone column (`max-w-[430px]`, `lg:max-w-2xl`) with the overlay `BottomDrawer` (5 shell tabs: Here/Map/Hold/Missions/Comms).
- The deck (`DesktopDeck.tsx`): persistent star map left (~58%, drag-resizable 35–75%, full-screen toggle), command column right (active screen + `HelpSlot`/NEXT strip + action dock + `DockedConsoleTabs`). Same `renderPanel` feeds both layouts, so the map mounts once.
- HUD (`TopHudBar.tsx`): at `xl` it collapses to one ~40px strip — title left, credits/energy chips centre-left, counters right.
- Density: `[data-desktop-density='compact'|'dense']` scoped CSS in `index.css` shrinks controls to 30/26px at ≥1024px (only while the deck is mounted). Prefs persist in `localStorage` (`desktopPrefs.ts`: split %, density, console height).
- Elemental components are mandatory (`ActionButton`, `StatusBadge`, `TradeRow`, `ProgressMeter`, `ModalSheet`, `Tabs`, …) and components may only import engine types/constants/render-math (ESLint `boundaries`). No game logic in UI: everything here is presentation over existing view models (`src/app/*View.ts`, `hudStats`, `nextStrip`).

---

## 2. Evidence

### 2.1 Stellaris anatomy (from the reference screenshots)

![Stellaris galaxy view vs our current desktop](img/00-stellaris-vs-current-galaxy.jpg)

The recurring Stellaris pattern across the galaxy, planet-summary, sidebar and ship screenshots:

1. **Full-bleed map/system view.** The 3D view fills the screen; UI floats _over_ it. Nothing is fenced into fixed columns.
2. **Top-centre resource strip.** Small icon+value chips with monthly deltas (`+12.3`), colour-coded when negative. Always visible, never wraps, tooltips explain.
3. **Left outliner ("sidebar").** Collapsible grouped list: Planets / Ships / Fleets / Armies — one-line rows with icons and alert badges. Clicking a row selects and centres that object.
4. **Floating selection window.** Selecting a planet/system/fleet opens a window anchored left (planet summary with tabs, stats, actions) _over_ the map; the map stays interactive behind it.
5. **Right-edge alert stack.** Notification cards pile top-right under the minimap area; crises get distinct colours.
6. **Bottom-centre time controls.** Date + pause/play/fast-forward cluster, always reachable with the mouse parked at screen bottom.
7. **Visual language.** Deep teal/slate translucent panels, thin pale borders, small-caps labels, tiny dense type, angled/clipped panel corners, rich hover tooltips (tooltips carry the long explanation, the chip carries the number).

### 2.2 What our current desktop actually looks like (all phases captured)

![Current shell vs proposed shell](img/01-current-vs-proposed-shell.jpg)

Findings from the captures (1440×900 unless noted; same seeds as `Screen.desktop` stories):

- **F1 — The map pane wastes its bottom quarter.** The route sheet (Origin / Route Energy / Anchored Itinerary / Launch Probe) is docked _inside_ the map pane on every phase — including Market and Job Board, where routing is irrelevant. It permanently eats ~25% of map height.
- **F2 — Two competing "next action" surfaces.** The NEXT strip (`HelpSlot`), the action dock, and the docked console tabs stack in the command column; on the Hub capture the orbit view is **clipped** by the dock (Sol's outer bodies fall below the fold) because the command column is only ~42% wide.
- **F3 — System view doesn't fit the column.** `StarSystemScreen` in the right pane is cramped/clipped (see 02/05 pairs); on mobile it gets the full width and reads beautifully. Desktop should give the _system_ the map treatment, not the column treatment.
- **F4 — HUD is quiet to a fault.** Credits/energy/codex/contracts are small chips at `xl`; there's no at-a-glance "where am I / what's ticking" cluster (transit ETA lives only in the right screen, contract deadlines only in tabs).
- **F5 — Alerts have no home.** Pirate risk, contract expiry, probe loss, codex discoveries surface as ONE strip (the NEXT/help slot picks a winner). Stellaris's stack is the right pattern for simultaneous alerts.
- **F6 — Console dominates when idle.** The docked console (default 280px) showing "Cargo Hold Empty" is dead weight in most phases; tabs (Cargo/StarBot/Log/Game/Goals/Debug) duplicate what an outliner + alert stack would show at a glance.
- **F7 — Density already works.** Compact/dense prefs, tabular numerals, resizable split and console height are genuinely good desktop behaviour — any Stellaris direction must keep them (and migrate saved prefs, see ❓Q10).
- **F8 — Mobile is a different, better-fitting layout.** Phone: full-width stage, bottom tab bar, overlay drawer, 44px targets, keyboard-aware chrome. **Nothing in this plan may change the DOM/classes below 1280px.** The mobile reference is the guardrail image in Story P0-1 / Appendix.

![Mobile guardrail — iPhone width, current](img/07-mobile-guardrail.jpg)

---

## 3. Prioritised user stories

Priority = player value ÷ risk, respecting dependencies. **P0 stories ship first and gate everything else.** Effort: S ≤ ~2 days, M ≈ 1 week, L ≈ 2+ weeks (one dev, incl. tests/stories). All stories reuse existing elementals and view models; no engine changes unless explicitly flagged.

```mermaid
flowchart TD
  P01[P0-1 Mobile non-regression contract] --> P02[P0-2 Desktop-only design tokens]
  P02 --> P11[P1-1 Top resource bar]
  P02 --> P12[P1-2 Left outliner rail]
  P02 --> P13[P1-3 Bottom command/time bar]
  P11 --> P21[P2-1 Split deck: dissolve route dock + map chrome]
  P12 --> P21
  P13 --> P21
  P21 --> P22[P2-2 Right alert stack replaces NEXT strip]
  P21 --> P23[P2-3 System view as inspector window]
  P23 --> P31[P3-1 Market as trade window]
  P23 --> P32[P3-2 Job Board as contracts window]
  P22 --> P41[P4-1 Focus mode for locked/timed phases]
  P21 --> P42[P4-2 Keyboard + hover-tooltip layer]
  P41 --> P43[P4-3 Prefs migration]
```

---

### P0-1 — Freeze the iPhone layout contract before touching anything

**As a** desktop player, **I want** the game to look and behave identically on my phone, **so that** this Stellaris work can never silently break the layout I play on most.

- **Breakpoint fence:** all new layout code lives behind the existing `isDeck` (`≥1280px`) branch in `Screen.tsx` or `[data-desktop-density]`-scoped CSS. No class changes to phone-rendered DOM.
- **Guard tests first:** (a) geometry/ARIA e2e at 393×852 for Hub/Market/Transit asserting current key boxes (tab bar, action dock, drawer) — modelled on `hud-geometry.spec.ts`/`layout-audit.spec.ts`, no pixel snapshots; (b) a unit contract that `Screen` renders `ScreenColumn` (not `DesktopDeck`) below the query (jsdom `matchMedia` stub already used in `Screen.test.tsx`).
- **Acceptance:** guard tests pass on current main _before_ P0-2; every later story's PR must show them green unchanged.
- **Files:** `tests/e2e/` (new mobile guard spec), `src/components/layout/Screen.test.tsx`. **Effort S. Risk: none. Blocks: all.** ❓Q1, Q2.

### P0-2 — Desktop-only Stellaris token layer (tokens, not components)

**As a** player, **I want** desktop panels to read as one Stellaris-like family, **so that** the deck feels like one console instead of two columns borrowed from the phone.

- New CSS custom properties under `[data-desktop-density]` (keep the existing fence): panel surface/border (deep teal translucent), small-caps label style, chip style — colours derived from existing `:root` tokens, **mobile tokens untouched**. **Decision (Q4): square corners everywhere** — no chamfer/`clip-path` styling.
- Elemental primitives get desktop density variants only if needed (`ActionButton`/`StatusBadge` via the density scope, as today) — no new raw `<button>`/hand-rolled badges (project rule).
- **Acceptance:** Storybook desktop stories show new tokens; phone stories pixel-identical (F8 guard); `npm run check:fast` green (boundaries: components still import only engine types/constants/render-math).
- **Files:** `src/index.css`, possibly `*Variants.ts` in `src/components/ui/`. **Effort S. Risk: low (scoped CSS). Decided:** Q3 inspired-by, Q4 square corners.

### P1-1 — Top resource bar, Stellaris-style

**As a** desktop captain, **I want** credits, energy (+regen), codex progress, contracts and probes in one centred strip, **so that** I can answer "what do I have and what's ticking?" without opening a tab.

![Current vs proposed — top bar + outliner + bottom bar](img/01-current-vs-proposed-shell.jpg)

- **Decision (Q5, custom): the top bar shows totals** — credits; energy (`86/100 · +1.0/m`); probe count (held + flying); active contract count (`2/4`); cargo element count (**distinct types**, tooltip lists units per stack — Q5-detail); location (**system › planet › moon** when at a body); and route details (**source → destination · hops/stops between**, e.g. `Sol → Born · 2 hops`). Each chip keeps the existing `Tooltip` long form (Energy 86/100 · +1.0/min solar · full in 14m). Negative/low states colour-coded via `StatusBadge` tones.
- No fake monthly balances: energy shows `+1.0/m`, credits show no delta.
- **Acceptance:** at 1280×800 the strip fits one line (no wrap — assert `top-hud-bar` height ≤ 44px in e2e); tooltips reachable by keyboard focus; phone HUD unchanged height (P0-1 guard).
- **Files:** `TopHudBar.tsx`, `HudChips.tsx`, `hudTooltips.ts` (new tip strings only). **Effort S. Reuse: high. Risk: low.** ❓Q5, Q6.

### P1-2 — Left outliner rail (our single ship, honestly labelled)

**As a** desktop captain, **I want** a collapsible left list of my ship, contracts, probes and known systems, **so that** I can jump/select anything in one click like Stellaris's outliner — without pretending I own an empire.

- Sections (data already exists in view models): **Ship** (location, energy, hold summary → Cargo tab), **Contracts** (`activeContracts`, deadline countdowns → Job Board/complete), **Probes** (`activeProbes` + held → probe panel), **Known systems** (`revealedNodeIds` with port/scan/risk badges → centres map + selects system). Alert badges reuse `contractAlerts`/`unreadLogAlerts` counts.
- Rows dispatch existing actions/open existing panels only (`openPanel`, map centre) — **no new engine actions**. Collapsible sections persist in desktop prefs (layout-only). **Placement (decided Q10+Q12: split panes stay):** the rail floats over the **left edge of the map pane** (collapsible to an icon strip), not a third column. **Decided (Q7): outliner supplements the console** — StarBot/Log/Debug remain available; StarBot additionally gets its own rail (Q22). **Decided (Q26):** a Saved-course row with Load sits in the rail. **Decided (Q25/Q8):** hold row shows type count only; functional ship labels, no invented ship name.
- **Acceptance:** unit tests for section builders in `src/app/` (pure, like other `*View.ts`); e2e: clicking a probe/system row centres/selects it at 1440px; rail hidden below 1280px (phone tabs unchanged).
- **Files:** new `src/components/layout/OutlinerRail.tsx` (≤150 lines, split rows into small components), `src/app/outlinerView.ts`, `DesktopDeck.tsx`/`Screen.tsx` wiring. **Effort M. Risk: medium (new surface duplicating console tabs — see ❓Q7).** ❓Q7, Q8.

### P1-3 — Bottom-centre command bar (clock + primary action)

**As a** desktop captain, **I want** the elapsed clock, current leg/ETA, and the primary action (Engage Warp / Tap to accelerate / Land) anchored bottom-centre over the map, **so that** my mouse has one home for "what now / how long" like Stellaris's time controls.

- Composition of existing pieces: clock from `elapsedSeconds` (**Day N · HH:MM**, Q6), ETA from `activeHop`, primary action = today's `actionDock` primary button (same dispatch), accelerate = today's `TIME_SKIP_CLICK` button. **Decided (Q9): no pause/speed controls** — the mockup's pause/fast-forward buttons are deleted from the proposal; real-time tick is unchanged and no engine work is needed.
- The NEXT strip stops floating mid-column: **decided (Q11) it becomes the top card of the right alert stack** (P2-2). One primary prompt, one place. **Decided (Q6):** clock renders `Day N · HH:MM` from `elapsedSeconds`.
- **Acceptance:** e2e at 1440px: bar visible in Hub/Transit/Mining, not overlapping map controls; keyboard focus order = bar actions reachable; phone action dock untouched.
- **Files:** `DesktopDeck.tsx` (CommandPane dock reposition), `HelpSlot.tsx`, `nextStrip.ts` (copy only). **Effort S–M. Risk: low–medium.** ❓Q9 (**the big one: is there a pause?**), Q11.

### P2-1 — Keep the split deck; dissolve the route dock, restyle the map pane chrome

**As a** desktop captain, **I want** to keep today's split panes (map left, screens right) but reclaim the map's bottom quarter and give the map Stellaris-style floating chrome, **so that** plotting feels like the galaxy view without a full-bleed rewrite.

> **Decision trail (Q10+Q12+Q13):** full-bleed galaxy was mocked up (pair below) and **rejected** — split panes stay; star details stay in the right column. What survives from the mockup: top-bar/outliner/alert/bottom-bar chrome, now mounted _inside_ the split deck (outliner floating over the map's left edge, alert stack over the right column).

![Current split vs mocked full-bleed (rejected direction) — chrome carries over into the split deck](img/02-current-vs-galaxy-selection.jpg)

- **Dissolve the always-docked route sheet** (F1): route summary (`Sol → Born · 2 hops · 4 EN · 4m`, source/dest/hops per Q5) moves to the top bar + bottom bar; the stops itinerary becomes the footer of the right-column selection panel; Launch Probe moves to the outliner/map controls. Map pane height goes to stars.
- **Selection stays in the right column (Q12)** as today, restyled as a Stellaris summary window: name, hop/energy/time from anchor, element hints, port/scan/lane-risk badges (all from `RouteSheet`/`routeSheetView` today), actions **Add stop / Send probe / Engage warp** (existing actions).
- Map tools (zoom, Plan/Info, Route/Codex/Risk/Ports lenses) become a compact top-right-of-map cluster (Stellaris puts map tools with the map, not in a page header).
- **Acceptance:** e2e: panes keep today's geometry contract (map ~58% default, divider drag 35–75% persisted — existing `desktop-layout.spec.ts` stays green, updated only for the dissolved dock); no pane overlaps another with selection panel + alert stack open at 1440px; route plotting end-to-end (tap star → Engage) works mouse-only.
- **Files:** `DesktopDeck.tsx`, `StarMapCanvas.tsx` chrome, `RouteSheet.tsx` (restyle/reposition), `desktopPrefs.ts` (outliner collapsed sections only — **no deckMode/full-bleed field needed**, Q10 rejected it). **Effort M. Risk: medium.** Decided: Q10 split, Q12 right column, Q13 dissolve.

### P2-2 — Right alert stack (replace the single NEXT strip on desktop)

**As a** captain mid-route, **I want** simultaneous alerts (pirate risk, contract expiry, probe retired, new discovery) stacked top-right, **so that** nothing important waits for a turn behind the NEXT prompt.

![Current dock/console stack vs alert stack](img/01-current-vs-proposed-shell.jpg)

- Cards from existing alert sources (`helpAlert`, `contractAlerts`, probe notices, discovery reveal) — same dismissal actions, new home. NEXT strip remains on phone; on desktop it is the top card (Q11). **Decided (Q14): unlimited stack** — every alert stays until acted on/dismissed (scrollable column over the right column's top-right; urgent-first ordering preserved). **Decided (Q22+detail): StarBot gets its own toggleable right rail** (open/closed remembered in desktop prefs) instead of only a console tab; when open it docks at the right edge _below_ the alert stack, and the console's StarBot tab remains for parity.
- **Acceptance:** unit tests for stack ordering (credits-at-risk outranks info, as today in `App.tsx`); e2e: two simultaneous alerts both visible at 1440px; dismiss works; `prefers-reduced-motion` respected (existing pattern).
- **Files:** new `src/components/layout/AlertStack.tsx`, `useContractsShell.ts` (read-only consumption). **Effort M. Risk: medium (alert fatigue/duplication with Log tab — ❓Q14).**

### P2-3 — System view as an inspector window (planets get room)

**As a** captain in orbit, **I want** the system/orbit view and body summary in a wide floating window over the map, **so that** bodies, hints and scan/land actions are readable without a clipped column (F3).

![Current orbiting body vs proposed system inspector](img/05-current-vs-system.jpg)

- `StarSystemScreen`/`OrbitingScreen` move from the command column into the selection-window slot (wide variant); body list (Stellaris "colonies in system" pattern) on the window's left, orbit canvas centre, body summary right — all existing components re-laid-out, no new sim.
- **Acceptance:** e2e at 1280×800: all bodies in current system reachable & orbit canvas unclipped; Scan/Land flows unchanged (existing specs green).
- **Files:** `StarSystemScreen.tsx`, `StarSystemOrbitView.tsx`, `BodyInfoCard.tsx`. **Effort M. Risk: medium.** ❓Q15 (window width vs split).

### P3-1 — Market as a Stellaris trade window

**As a** trader at a spaceport, **I want** port summary left and a full-width bid/ask table right (like a planet window with a market tab), **so that** comparing 118 elements and selling a hold is a scan, not a scroll through a phone-width column.

![Current market vs proposed trade window](img/03-current-vs-market.jpg)

- Reuse `TradeRow` (symbol/name/rarity/bid/ask/Buy/Sell) in a table layout; filters (All / In hold / For Codex / Rare+) and search already exist; price-vs-average colour already computed. Summary column = existing hold/credits view model. Quantity steppers via `InputControls`.
- **Acceptance:** **mouse/touch only in v1 (decided Q16)** — no market shortcuts; buy/sell flows identical (existing market e2e); table fits 1280px without horizontal scroll.
- **Files:** `SpaceportMarketScreen.tsx`, `TradeSheet.tsx`. **Effort M. Risk: low–medium.**

### P3-2 — Job Board as a contracts (Situation Log) window

**As a** captain choosing work, **I want** contracts as sortable rows with distance tier, deadline and CR/EN payout up front, **so that** I can pick the best trip the way Stellaris presents situation-log entries.

![Current job board vs proposed contracts window](img/04-current-vs-jobboard.jpg)

- Reuse `ContractCard`/`ContractChips` sorted by existing sort pills (Best CR/EN / Soonest / On the way); active contracts (max 4) pinned in the summary column with countdowns; accept stays inline with deposit shown. Empty state keeps today's copy direction.
- **Acceptance:** sort/filter behaviour unchanged (existing job-board tests); deadline countdowns tick; deposit-at-risk appears in alert stack (P2-2).
- **Files:** `SpaceportJobBoardScreen.tsx`, `ContractCard.tsx`. **Effort S–M. Risk: low. Decided (Q17): table rows on desktop**, cards on phone.

### P4-1 — Focus mode for locked & timed phases

**As a** player in a pirate ambush or landing minigame, **I want** everything except the stakes, the clock and the controls to step aside, **so that** timed moments feel like Stellaris crisis screens — big, centred, unambiguous.

![Current minigame-in-column vs proposed focus mode](img/06-current-vs-focus-minigame.jpg)

- Keyed purely off `traitsOf(state)` (engine-first: layout obeys, never decides): `routeLocked` or timed `MINIGAME`/`LANDED_MINING` → outliner/console/map chrome collapse, minigame centred (**decided Q18: fill available stage, max ~960px wide**), stakes + countdown in the top bar, primary/assist action in the bottom bar. **Decided (Q27):** install gate and victory screen get the same centred-window-over-dimmed-galaxy treatment. Phone minigames unchanged.
- **Acceptance:** e2e per locked phase at 1440px (no outliner, minigame canvas ≥ 60% width); exit restores previous panel state; reduced-motion respected.
- **Files:** `Screen.tsx`/`DesktopDeck.tsx` (chrome visibility), `MinigameHost.tsx` sizing. **Effort M. Risk: medium (minigame canvas sizing at 1280px — ❓Q18).**

### P4-2 — Keyboard & hover layer (desktop-native behaviour)

**As a** desktop player, **I want** hover tooltips that explain, and keys that navigate (Esc closes windows, `[`/`]` zoom, arrows pan, `1–5` jump panels) **so that** the mouse-first Stellaris feel doesn't strand keyboard users (VoiceOver/StarBot parity included).

- Tooltips: extend `Tooltip`/`hudTooltips` pattern to map nodes, lanes, outliner rows (risk, hints, countdowns). Keyboard: one `useDesktopKeys` hook in layout (presentation-only shortcuts → existing callbacks; **no dispatch of new game actions**; Space-pause only if ❓Q9 engine change happens).
- **Acceptance:** axe checks (`desktop-a11y.spec.ts` pattern) pass; every tooltip trigger is focusable; shortcuts listed in the Game tab/help (existing `HelpBar` surface).
- **Effort M. Risk: medium (shortcut collisions with StarBot input — ❓Q19).**

### P4-3 — Prefs migration & settings surface

**As a long-time player, I want** my split/density/console-height preferences to survive the new deck, **so that** upgrading layout is invisible. Extend `DesktopPrefs` with outliner collapsed sections + StarBot-rail open state (Q22-detail: **toggleable, remembered**); **no `deckMode` field** — Q10 kept split panes, so existing `splitPercent`/`density`/`drawerHeightPx` prefs carry over unchanged. Tolerant parser already falls back field-by-field (`parseDesktopPrefs`). Settings live in the existing `DesktopSettings` popover (Steppers/Toggles via elementals), plus a "Reset layout" that restores defaults without touching the save. **Effort S. Decided:** Q10 split, Q22 toggleable rail.

---

## 4. Architecture & testability notes (applies to every story)

- **Engine-first:** zero engine changes in P0–P3. If ❓Q9 (pause) is yes, that's a separate engine proposal (tick gating in `useCentralizedTick`/reducer + offline interplay) — never smuggle it into a layout PR.
- **Boundaries:** new components import engine _types/constants/render-math only_; data flows through `src/app/*View.ts` pure builders (unit-tested like `routeSheetView`); dispatch stays the only write path.
- **Reuse or it didn't happen:** `ActionButton`, `StatusBadge`, `TradeRow`, `ProgressMeter`/`LaneProgress`, `ModalSheet`, `Tabs`, `Tooltip`, `HudChips`, `ContractCard(s)`, `RouteSheet`. New primitives (outliner rail, alert stack, selection window) go in `src/components/layout/` with Storybook stories _before_ screen use (≤150 lines/component, complexity ≤10).
- **Both layouts, one panel renderer:** keep `renderPanel('nav')` single-mount discipline; the deck-mode switch must not remount the map (today's invariant).
- **Testing matrix per story:** pure view-builder unit tests → component tests (RTL, role queries) → Storybook desktop story (1440 + 1280) → Playwright geometry at 1280×800 & 1440×900 (+1920×1080 spot check ❓Q20) → P0-1 mobile guard green. No pixel-snapshot tests (project rule). Coverage ≥85% on new lines (`diff-coverage` gate).
- **Verification budget:** per CLAUDE.md — iterate with `tsc` + touched tests; one `npm run verify` per PR; UI PRs add e2e/storybook builds + screenshots once at PR creation.

```mermaid
flowchart LR
  subgraph Phone["<1280px — unchanged"]
    COL[ScreenColumn + BottomDrawer<br/>44px targets, keyboard-aware]
  end
  subgraph Desktop[">=1280px — this plan"]
    TOP[Top resource bar P1-1]
    OUT[Outliner rail P1-2]
    GAL[Full-bleed galaxy P2-1]
    WIN[Selection / system / trade windows P2-3 · P3]
    ALR[Alert stack P2-2]
    BOT[Bottom command bar P1-3]
  end
  COL -.->|isDeck fence| Desktop
```

---

## 5. Open questions — please answer (recommendation first)

> Format: **Recommendation** · alternatives · what it blocks. Answering "rec." = accept the bold option.

### Decision log (2026-12-11 — all 28 asked via question tool and answered)

| Q          | Decision                                                                                                                                                                                 | Stories affected |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Q1         | Keep ≥1280px only; phone/tablet portrait untouched                                                                                                                                       | P0-1             |
| Q2         | Mobile guard: 393×852 Hub/Market/Transit/Mining geometry tests                                                                                                                           | P0-1             |
| Q3         | Inspired-by Stellaris anatomy, our palette/type                                                                                                                                          | P0-2             |
| Q4         | **Square corners everywhere** (no chamfer) — overrides recommendation                                                                                                                    | P0-2             |
| Q5         | **Custom top bar totals:** credits · energy+regen · probe count · contract count · cargo element types (tooltip: units) · location system›planet›moon · route source→dest + hops between | P1-1             |
| Q6         | Clock `Day N · HH:MM` from `elapsedSeconds`                                                                                                                                              | P1-1, P1-3       |
| Q7         | Outliner **supplements** console (explained, then accepted)                                                                                                                              | P1-2             |
| Q8         | Functional labels, no invented ship name                                                                                                                                                 | P1-2             |
| Q9         | **No pause/speed** — real-time tick unchanged, no engine work                                                                                                                            | P1-3, P4-2       |
| Q10        | **Keep split panes** (explained "full-bleed", then rejected) — overrides recommendation                                                                                                  | P2-1, P4-3       |
| Q11        | NEXT strip = top card of right alert stack                                                                                                                                               | P1-3, P2-2       |
| Q12        | Star details stay in **right column** — overrides recommendation                                                                                                                         | P2-1             |
| Q13        | Dissolve docked route sheet (summary→bars, stops→selection footer, probes→outliner)                                                                                                      | P2-1             |
| Q14        | **Unlimited alert stack** until acted/dismissed — overrides recommendation                                                                                                               | P2-2             |
| Q15        | Wider inspector window (~720px) over map side for system view                                                                                                                            | P2-3             |
| Q16        | Market mouse/touch only in v1 (no shortcuts) — overrides recommendation                                                                                                                  | P3-1             |
| Q17        | Job Board table rows on desktop, cards on phone                                                                                                                                          | P3-2             |
| Q18        | Minigames fill stage, max ~960px, centred                                                                                                                                                | P4-1             |
| Q19        | Shortcuts inert while typing                                                                                                                                                             | P4-2             |
| Q20        | Design to 1920; beyond, centre composition                                                                                                                                               | P2-1 acceptance  |
| Q21        | Mouse layout on touch laptops; map node hit areas stay generous                                                                                                                          | P1-1, P2-1       |
| Q22        | **StarBot gets its own right rail** — overrides recommendation                                                                                                                           | P2-2, P1-2       |
| Q22-detail | StarBot rail toggleable, open state remembered in prefs                                                                                                                                  | P4-3             |
| Q23        | Subtle fade/slide ≤150ms, off with reduced motion                                                                                                                                        | P0-2, P2-1       |
| Q24        | Never say "Stellaris" in-game                                                                                                                                                            | all copy         |
| Q25        | Hold row = type count only; detail in Cargo tab                                                                                                                                          | P1-2             |
| Q26        | Saved-course row with Load in outliner                                                                                                                                                   | P1-2             |
| Q27        | Install gate + victory = centred window over dimmed galaxy                                                                                                                               | P4-1             |
| Q28        | Order: P0 → P1 → market/jobs → focus mode, one draft PR per step                                                                                                                         | programme        |

**Revised desktop anatomy (post-decisions):** full-width top bar (Q5 totals) · split deck below — map pane (~58%, resizable) with floating outliner over its left edge + map controls top-right, route dock dissolved · command column with selection/system/market/jobs windows, alert stack (unlimited, NEXT on top) over its top-right, StarBot toggle rail at the right edge below the alerts, action dock + console at its foot · bottom command bar (Day/clock, ETA, primary action, tap-to-accelerate) — no pause/speed (Q9). Phone (<1280px) DOM/classes unchanged throughout (Q1/Q2).

1. **❓Q1 Breakpoint:** Rec. **Keep ≥1280px as the only desktop trigger** (phone/tablet portrait untouched; large tablets get the phone layout, scaled). Alt: add a 1024–1279px "compact deck". Blocks: P0-1 scope. _Why:_ 1024px split would squeeze both panes below usable widths (command min is already 360px).
2. **❓Q2 Guard intensity:** Rec. **Geometry guards at 393×852 (iPhone 16) for Hub/Market/Transit/Mining**, reusing existing audit helpers. Alt: also lock 430px (max phone column) and landscape. Blocks: P0-1 tests.
3. **❓Q3 Fidelity:** Rec. **"Inspired by" — Stellaris anatomy & density, our palette/type.** Alt: near-clone panel styling. Blocks: P0-2. _Avoids uncanny imitation + keeps brand tokens._
4. **❓Q4 Angled corners:** Rec. **Subtle `clip-path` chamfer on windows only** (not buttons/chips). Alt: square corners everywhere (safer for focus rings). Blocks: P0-2.
5. **❓Q5 Resource deltas:** Rec. **Energy shows `+1.0/m`; credits/codex/contracts/probes show plain values** (no invented balances). Blocks: P1-1.
6. **❓Q6 Date/clock:** Rec. **Show elapsed run time as `Day N · HH:MM`** derived from `elapsedSeconds` (no invented in-fiction calendar). Alt: hide clock when not in transit. Blocks: P1-1/P1-3.
7. **❓Q7 Outliner vs console tabs:** Rec. **Outliner supplements, console tabs remain** (StarBot/Log/Debug stay in the docked console; Cargo/Game/Goals move to outliner clicks). Alt: outliner replaces console entirely. Blocks: P1-2, P2-2.
8. **❓Q8 Ship name:** Rec. **Label rows by function ("Ship — Sol orbit"), no invented ship name.** Alt: you name the ship in a future engine change. Blocks: P1-2 copy.
9. **❓Q9 ⏸ Pause / speed — ENGINE QUESTION:** Rec. **No pause or speed controls in this programme.** The tick is real-time and idle-progression is a design pillar; `TIME_SKIP_CLICK` stays the only acceleration. Alt: 1×/2×/4× speed (needs engine + offline + minigame-cadence design, separate proposal). **Mockups show pause/speed only to ask.** Blocks: P1-3 bottom bar contents, P4-2 Space shortcut.
10. **❓Q10 Deck mode default:** Rec. **Full-bleed galaxy becomes default at ≥1440px; split stays at 1280–1439px and remains a persisted user choice** (`deckMode: 'split'|'full'`, default migrated by width). Alt: full-bleed everywhere / split everywhere (status quo). Blocks: P2-1, P4-3 prefs.
11. **❓Q11 NEXT strip's desktop home:** Rec. **Alert stack top card** (dismissible only by acting/following it, like today). Alt: bottom-bar label. Blocks: P1-3 + P2-2 (pick one, not both).
12. **❓Q12 Selection window anchor:** Rec. **Fixed left-of-centre window** (Stellaris planet-window position), map stays interactive around it. Alt: anchored to the clicked star (can clip at edges). Blocks: P2-1.
13. **❓Q13 Route sheet fate:** Rec. **Dissolves**: summary → bottom bar, stops list → selection window, probes → outliner. Alt: keep as collapsible bottom-of-map sheet. Blocks: P2-1 layout.
14. **❓Q14 Alert life-cycle:** Rec. **Alerts persist until acted/dismissed, max 3 stacked**, overflow count chip. Alt: auto-expire info alerts. Blocks: P2-2.
15. **❓Q15 System window width:** Rec. **Window = 720px max, centred-left over galaxy**; orbit canvas scales inside. Alt: reuse split column (status quo, clipped). Blocks: P2-3.
16. **❓Q16 Market keyboard:** Rec. **`/` search, ↑/↓ rows, Enter buys 1 with stepper override.** Alt: mouse-only v1. Blocks: P3-1, P4-2.
17. **❓Q17 Job-board density:** Rec. **Table rows at desktop** (cards on phone). Alt: card grid. Blocks: P3-2.
18. **❓Q18 Minigame sizing:** Rec. **Canvas min(stage-fitted, 960px wide) centred; HUD/outliner hidden.** Alt: fixed aspect stages. Blocks: P4-1 (esp. 1280px width).
19. **❓Q19 Shortcut collisions:** Rec. **Shortcuts inert while typing in StarBot/search** (mirror phone keyboard-open behaviour). Alt: none. Blocks: P4-2.
20. **❓Q20 Ultrawide/1920+:** Rec. **Design/verify to 1920×1080; beyond that, centre the composition (max-width shell) rather than stretching the galaxy.** Alt: fluid to 3440. Blocks: P2-1 acceptance.
21. **❓Q21 Touch laptops:** Rec. **Desktop deck keeps mouse+keyboard affordances; touch targets stay 30px in density mode but map nodes keep current hit areas.** Alt: detect coarse pointer → phone layout. Blocks: P1-1/P2-1 pointer rules.
22. **❓Q22 StarBot on desktop:** Rec. **Stays a console tab (bottom-right console), alert stack links to it; no new chat surface.** Alt: komms-style right rail (fights P2-2 for the same edge). Blocks: P1-2/P2-2 layout.
23. **❓Q23 Sound/motion:** Rec. **No new animation beyond existing reduced-motion-safe pulses; window open = fade/slide ≤150ms.** Blocks: P0-2/P2-1.
24. **❓Q24 Naming in UI:** Rec. **Avoid the word "Stellaris" in-game** ("Command Deck", "Galaxy", "Outliner"). Alt: homage labelling. Blocks: all copy.
25. **❓Q25 Ship/hold data depth:** Rec. **Outliner hold row shows stack count + codex-new count only** (detail stays in Cargo tab). Alt: full hold list in rail. Blocks: P1-2 rows.
26. **❓Q26 Saved-course visibility:** Rec. **Saved course appears as an outliner "Saved course" row with Load.** Alt: only on map. Blocks: P1-2.
27. **❓Q27 Victory/install gates on desktop:** Rec. **Centred window over dimmed galaxy** (same focus treatment as P4-1). Alt: current column. Blocks: P4-1 scope.
28. **❓Q28 Order vs ship-it:** Rec. **P0→P1→P2-1a→P3→P2-1b/P4**, each a draft PR with its own verify + screenshots. Alt: one big-bang deck rewrite. Blocks: programme plan.

---

## Appendix A — Current-state captures (for reviewers without a build)

| Phase           | 1440×900                                                          | Notes                                      |
| --------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| Star System Hub | [img/current-hub-1280.jpg](img/current-hub-1280.jpg) (1280 shown) | F1/F2 visible: route sheet + clipped orbit |
| Market          | [img/current-market-1440.jpg](img/current-market-1440.jpg)        | Phone-width table in wide pane             |
| In Transit      | [img/current-transit-1440.jpg](img/current-transit-1440.jpg)      | ETA only in right screen                   |
| Landed Mining   | [img/current-mining-1440.jpg](img/current-mining-1440.jpg)        | Cycle ring cramped, console dead weight    |

All 12 phase scenarios were captured at 1440×900, 1280×800 and 393×852 during this review (seeded via the same `PHASE_SCENARIOS` fixtures the `Screen (Desktop)` stories use); the pairings in §3 show the six that drive decisions.

## Appendix B — Sources & method caveats

- Stellaris reference images: Interface In Game, <https://interfaceingame.com/games/stellaris/> (galaxy view paired in §2.1; planet-summary/sidebar patterns distilled in §2.1). Screenshots are tiny (500px) — anatomy, not pixel targets.
- Current-state screenshots: built app (`npm run build` + `vite preview`), Playwright Chromium, seeded IndexedDB runs; viewport 1440×900 / 1280×800 / 393×852. Storybook: `npm run build-storybook` succeeded; desktop stories reviewed in source (`DesktopDeck.stories.tsx`, `Screen.desktop.stories.tsx`) and used as viewport/seed references.
- Proposed screens: hand-built HTML/CSS mockups at 1440×900 over crops of the real galaxy capture — layout proposals, not implementation. Treatments like pause buttons in mockups are questions (❓Q9), not commitments.
- Engine claims traced to `gameStateMachine.types.ts` (phases/actions/state), `phaseTraits.ts`, `constants.ts`, and the shell files cited in §1.3.
