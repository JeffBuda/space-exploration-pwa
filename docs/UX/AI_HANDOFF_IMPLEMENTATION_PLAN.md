# AI Handoff & Implementation Plan — Space Explorer UX Overhaul

|                       |                                                                                                                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Audience**          | A future AI agent (or engineer) who will implement every suggestion in [`UX_REVIEW.md`](UX_REVIEW.md), starting with zero context.                                                                                                                                                          |
| **Written**           | 2026-12-08, against `main` at `0d36a8b` (branch `t3/ux-review-mobile-desktop`). No `src/` file had been changed when this was written.                                                                                                                                                      |
| **Authority order**   | `CLAUDE.md` → the code → **this document** → `UX_REVIEW.md`. Where two disagree, the earlier one wins. This document corrects the report (see §4.3).                                                                                                                                        |
| **Updated**           | 2026-12-08: the solver is moving into `playkit/autopilot` (external workstream **E1**) and `CLAUDE.md` is being amended from "the bot plays using only the engine" to "engine + playkit". This supersedes the earlier "extract the selectors into `src/engine`" design; see §4.2 and WI-04. |
| **Brief**             | **Mobile / iOS PWA first**, players check in for **1–3 minutes**, **evolve** the current dark-cyan look (no new identity), new mechanics are allowed _within the repo's hard exclusions_ (§2.3).                                                                                            |
| **How it is ordered** | By **impact on a 1–3-minute mobile check-in ÷ effort**, then by dependency. Work items (WI-01 … WI-20) in §6 are in the order you should build them.                                                                                                                                        |

---

## 0. How to use this document

1. **Read §1–§5 completely before editing anything.** They contain the rules that make PRs mergeable and the facts that make the designs correct.
2. **Build work items in the order of §5.** Each work item (WI) is sized to be **one PR** (some are explicitly split into `a/b/c` PRs). Do not bundle WIs.
3. **Every WI follows the same template:** Goal → Why (impact) → Prototype → Current code (verified paths) → Steps → Engine / state → Persistence → Components & stories → Tests → Acceptance criteria → Dependencies → Size → Risks.
4. **Re-verify before trusting.** File paths were verified at `0d36a8b`. Line numbers drift: `grep` for the quoted strings instead. If a path is gone, search for the symbol name.
5. **Prototypes are intent, not pixels.** The 16 boards in `img/after/` (sources in `mockups/*.html`, `mock.css`, `mock.js`) show hierarchy, copy and layout. Numbers in them are illustrative. Build with the repo's real components and tokens, not by copying the mock CSS.
6. **Ask only when blocked.** §10 lists open product questions with **default assumptions**. Proceed on the default and record the assumption in the PR description.
7. **Finish every PR with the checklist in §11 and the `pr-audit-handoff` skill.** PRs are **Draft**, never merged without the repo owner's approval.
8. **External dependency E1.** Another workstream is moving the headless solver out of `endgameSimulation.test.ts` into `playkit/autopilot` (production code cannot import tests) and amending `CLAUDE.md` to "engine + playkit". WI-04, and the parts of WI-05, WI-08, WI-09, WI-12 and WI-13 that need "the best next move", build on that module. **Never extract or copy the solver yourself.** See §4.2 and the sequencing note in §5.

---

## 1. Product context (what you are improving)

**Space Explorer** is an idle/clicker 4X-lite PWA. The player pilots one ship across a seeded sector of **54 star systems**. **The win condition is discovering all 118 elements of the periodic table** (`TOTAL_CODEX_ELEMENTS = 118`, "Codex victory"; the player may then continue in Endless mode).

### 1.1 The loop

```mermaid
flowchart LR
  A[Scan a body<br/>30 s] --> B[Mine an element<br/>cycle 30 s to 45 min by rarity]
  B --> C{New element?}
  C -- yes --> D[Codex +1 → victory at 118]
  C -- no --> E[Cargo, unlimited hold]
  E --> F[Sell or deliver a contract]
  F --> G[Credits]
  G --> H[Buy rare elements at ports<br/>buying also discovers them]
  H --> D
  D --> K[Pick next system<br/>1 EN and 60 s per LY]
  K --> A
```

### 1.2 The numbers that shape every UX decision

| Fact                                                                                                                                                                                                                                                                                                                                                                                 | Source (verified)                                                             | UX consequence                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1 EN per LY, 60 s per LY, regen **+1 EN/min** (0 while mining), max **100** EN                                                                                                                                                                                                                                                                                                       | `GAME_CONSTANTS` in `src/engine/constants.ts`                                 | "Can I afford this?" and "when am I full?" are constant questions; the HUD shows neither. |
| Body scan **30 s**; system scan **5 EN** (`FRONTIER_SCAN_ENERGY_COST`)                                                                                                                                                                                                                                                                                                               | `GAME_CONSTANTS`                                                              | Scanning is a short wait; frontier charting is a deliberate spend.                        |
| Mining cycle **30 s / 90 s / 5 m / 15 m / 45 m** by rarity                                                                                                                                                                                                                                                                                                                           | `CYCLE_DURATION_SECONDS_BY_RARITY` in `src/lib/game.ts`                       | Long waits dominate play; waiting must be a designed state.                               |
| Clicker combo base **1.35**, decay **800 ms**, accelerates scan, descent, mining, warp                                                                                                                                                                                                                                                                                               | `GAME_CONSTANTS.CLICKER_*`                                                    | The tap target is a core mechanic: best thumb-zone real estate.                           |
| Contracts: **max 4** (`MAX_ACTIVE_CONTRACTS`), deposits, wall-clock deadlines                                                                                                                                                                                                                                                                                                        | `src/engine/constants.ts`, `contractEngine.ts`                                | Needs a persistent tray and a feasibility signal.                                         |
| Pirates are a **seeded lane property** (`RouteEdge.hasPirates`; 12 % safe / 30 % unsafe-adjacent). The **first hop through a pirated lane is always ambushed**; Sol-origin hops are immune. Evasion meter starts **50**, drains **5/s**, each tap adds **5** (+10 %/combo tier, ≤ 2×). Toll = **half (floor, ≥ 1) of the single most valuable stack**; an **empty hold costs 5 EN**. | `src/engine/pirates.ts`, `PIRATE_EVASION`, `PIRATE_EMPTY_HOLD_ENERGY_PENALTY` | The risk is fully computable in advance and never shown.                                  |
| A full headless playthrough is **≈ 27 game-hours / ≈ 1,060 actions** (10-seed basket: 271 h, 10,593 actions)                                                                                                                                                                                                                                                                         | `src/engine/endgameSimulation.test.ts`                                        | A run spans many sessions: the app must support _resuming_, not only playing.             |
| Offline progression exists and returns an `OfflineSummary` (mined, arrivedAt, transitRemainingSeconds, energyRecharged, codexVictory, expiredContracts)                                                                                                                                                                                                                              | `src/engine/offlineProgression.ts`                                            | The "welcome back" moment can be rich without new engine work.                            |

### 1.3 The 13 game phases (`GamePhase` in `src/engine/gameStateMachine.types.ts`)

`INSTALL_GATE` · `STAR_SYSTEM_HUB` · `SPACEPORT_WELCOME` · `SPACEPORT_MARKET` · `SPACEPORT_JOB_BOARD` · `IN_TRANSIT` · `PIRATE_ENCOUNTER` · `PIRATE_LOSS` · `ORBITING_BODY` · `LANDING_APPROACH` · `UNSAFE_RECOVERY` · `LANDED_MINING` · `CODEX_VICTORY`.

Each phase renders one screen (`src/components/screens/*`, `src/components/contracts/*`), routed by `App.tsx` through `src/app/render*.tsx`. A standalone `WelcomeScreen.tsx` (`WELCOME_BRIEFING`) exists but is **not routed** and is flagged `wip` in `FEATURE_REGISTRY`.

### 1.4 What the review found (one paragraph per theme; evidence is in `UX_REVIEW.md` §1, §5, App. A/B)

1. **Orientation** — the game never says what to do next. The solver's whole strategy is _contract delivery first, then the system with the best undiscovered-element hint weight ÷ energy, then scan the frontier_. The UI has no equivalent sentence.
2. **Reward** — discovering an element _is_ winning, yet it looks like any other tick. The Codex is a 9 px grid in a tab called "Goals".
3. **Waiting** — the dominant state is empty (warp = one monospaced number) and the return moment is two lines.
4. **Danger** — pirate lanes are deterministic yet invisible; the ambush screen doesn't state the stakes; the loss screen can show `−0 EN`.
5. **Legibility** — **71.1 %** of mobile text nodes and **64.4 %** of desktop text nodes render at ≤ 11 px (sizes 7–11 px dominate). A raw float (`Need 6.976113333333341 EN`) leaks into the UI.
6. **Navigation** — seven drawer tabs including **Game** and **Debug**; the map (the most 4X surface) is a ~35 %-height strip inside a drawer.
7. **Desktop** — the ≥ 1280 px deck is the phone UI in a 40 % pane; contracts render twice; 431–1279 px gets a centred phone column.

---

## 2. Non-negotiable rules

These come from `CLAUDE.md`, `AGENTS.md`, the `pr-audit-handoff` skill (`.claude/skills/pr-audit-handoff/SKILL.md`) and the lint/depcruise configs. **They are the reason PRs get rejected.** Re-read `CLAUDE.md` yourself; it wins over this summary.

### 2.1 Architecture

- **Engine-first.** Everything that decides game outcomes (timers, mining, pirates, discovery, economy, victory) is pure TypeScript in `src/engine/`, driven by actions (`TICK`, `TIME_SKIP_CLICK`, …) and reproducible from the seed. **No `Date`, `Math.random`, React or DOM in the engine.** Components and hooks only render state and dispatch actions; they never own game-affecting timers or randomness. The code that _chooses actions_ for the headless bot (the solver / autopilot) is **not** engine: it lives in **`playkit/autopilot`** (external workstream E1). Production code may import it, but it never decides outcomes — the reducer does.
- **The headless bot must still be able to win the whole game using only the engine + playkit.** This is the wording E1 is amending into `CLAUDE.md` (checkouts that predate E1 still say "using only the engine"). The 10-seed basket test (`src/engine/endgameSimulation.test.ts` today; E1 may relocate it — find it with `grep -rl runSimulation . --include=*.ts --exclude-dir=node_modules`) must stay green after every engine **or** playkit change. **Do not edit `CLAUDE.md` from a UX PR**; E1 owns that amendment.
- **Layer boundaries** (`boundaries/dependencies` in `eslint.config.js`, plus `npm run depcruise`): one-way `types → constants → engine → hooks → components → App.tsx`, with **`playkit` slotted in by E1** (expected: above the engine, below hooks; read the amended `.dependency-cruiser.cjs` / `eslint.config.js` once it lands). **Components may import only engine _types_, `constants.ts` and the pure render-math helpers (`routeEngine`, `systemOrbitLayout`).** Game logic reaches components through **hooks** or **`src/app`** view-models (`src/app/viewModels.ts`, `shellTypes.ts`, `render*.tsx`). If you need an engine selector (or playkit advice such as the Next objective) in a component, call it in `src/app` or a hook and pass the result down as props.
- **Elemental UI is mandatory.** Screens compose `src/components/elements/*`: `ActionButton`, `StatusBadge`, `InputControls` (Stepper, ToggleSwitch, PillGroup, SearchField), `DropdownAndMenu`, `Tabs` (`ElementalTabs`), `ProgressMeter`, `ModalSheet`, `CadenceClickerButton` (+ `HelpBar`, `Tooltip`). **No raw `<button>/<select>/<input>`, no bespoke progress/badge markup, no hard-coded colours, no injected `<style>`.** A new primitive goes in `src/components/elements/` **with a Storybook story written first** (`src/stories/<NN-Group>/<Name>.stories.tsx`).
- **Budgets (ESLint, `--max-warnings 0`):** components ≤ 150 lines/function (aim ≤ 60), complexity ≤ 10, depth ≤ 4, max-lines 220/file; app & lib functions ≤ 200 lines, complexity ≤ 20, depth ≤ 5. No `any`. `strictTypeChecked` + `stylisticTypeChecked`. Use `lookup(record, key)` from `src/lib/records.ts` for `Record<string, T>` lookups that can miss, `omitKey` instead of `delete`, and `noop` from `src/lib/noop.ts` instead of empty callbacks.
- **Types.** Prefer `interface` for object shapes, `type` for unions; `readonly` for immutable data.
- **Feature registry.** `src/lib/featureFlags.ts` (`FEATURE_REGISTRY`: `screens`, `drawerTabs`, `controls`; `verified` | `wip`) must be updated whenever you add/rename/remove a screen, drawer tab or control. `DrawerTabId` is currently `'nav' | 'cargo' | 'chat' | 'log' | 'game' | 'debug' | 'achievements'`.
- **Persistence.** Saves live in IndexedDB (`space_idle_db`) via `src/lib/persistence.ts`. **Every new `GameState` field needs a defaults function chained into the migration** (`withContractDefaults → withProbeDefaults → withEvasionDefaults`, via `toValidPersistedRun` and `isValidGameState`) **and a test that loads an old save**. Initial state is built in more than one place (`grep "probeChartedEdgeIds: \[\]"` hits `gameStateMachine.ts` and `gameStateMachine.transitions.ts`): add the new field at **every** site.

### 2.2 Tests and tooling

- **No pixel-snapshot tests** (`toHaveScreenshot()`). Assert UI contracts through **geometry and semantic ARIA/role queries.**
- **Diff coverage ≥ 85 %** of the executable lines you add/modify (`npm run diff-coverage`, compares to `origin/main`).
- `knip` counts unit tests as usage; **`knip:prod` does not** — a function only its own test calls is flagged as dead code. Do not add speculative exports.
- Stories are required for new elemental/shared components. Story conventions: file `src/stories/<NN-Group>/<Name>.stories.tsx`, `title: '00-Elemental-UI/<Name>'`, `tags: ['autodocs']`, `parameters.viewport: { defaultViewport: 'iphone14' }`, story exports `_01_Name` with `name: '01_Name'`. Existing groups: `00-Elemental-Compositions`, `00-Elemental-UI`, `01-Onboarding-And-Lifecycle`, `01-Screens`, `02-Bottom-Drawer`, `02-Core-Shell-And-Map`, `04-Hazards-And-Endgame`, `05-System-And-Diagnostics`.
- Mutation testing (Stryker, engine only) is **advisory** — never make it required.

### 2.3 Hard exclusions (from the `pr-audit-handoff` skill) — do **not** build these

- **Frameworks:** `solid-js`, `@kobalte/*`, `corvu`.
- **Mechanics:** ship upgrades (engine / hull / shield / weapon / scanner / cargo), alien relics, synthetic/refined alloys, Dark Matter, "Overflow Reserve Energy", consumable time-skip chips.
- **Implementation:** `localStorage` for saves; `setInterval` for core timers; **cargo capacity caps** (the hold is unlimited by design); non-integer credits.

> **Consequence for this plan:** the report's A13 idea "Credit sinks (ship upgrades …)" is **dropped**. §6 WI-19 replaces it with rule-compliant ideas. `localStorage` may be used only for per-viewer UI conveniences (a remembered tab or filter), never for game state.

### 2.4 PR rules (every PR)

1. Run the checklist in §11 and fix everything. 2. Invoke the **`pr-audit-handoff`** skill and append its Code Review Bundle **last** in the PR description. 3. **Always a Draft PR** (`gh pr create --draft`). 4. **Never merge** without explicit user approval. 5. PR description order: natural-language summary → **Pull Request Explanation** (pseudocode + at least one Mermaid diagram + risks/gaps) → Code Review Bundle. 6. **UI PRs attach mobile (390×844) and desktop (1280×800) screenshots with `gh ... --attach`** and **never commit them** (this `docs/UX/` folder is a one-off exception the repo owner requested). 7. Commit trailer: `Co-Authored-By: Claude <model> <noreply@anthropic.com>`; PR footer: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

---

## 3. Verified codebase map

### 3.1 Data flow

```mermaid
flowchart TB
  subgraph engine["src/engine (pure)"]
    GSM[gameStateMachine*.ts<br/>reducer + handlers] --> ST[(GameState)]
    PIR[pirates.ts] --> GSM
    MIN[mining.ts] --> GSM
    OFF[offlineProgression.ts] --> GSM
    ROUTE[routeEngine.ts<br/>starMapDiscovery.ts] --> GSM
  end
  subgraph hooks["src/hooks"]
    UPG[usePersistentGame] --> ST
    TICK[useCentralizedTick<br/>TICK dispatcher]
  end
  subgraph app["src/app"]
    VM[viewModels.ts<br/>shellTypes.ts<br/>render*.tsx]
  end
  subgraph ui["src/components"]
    SCR[screens/*] --- EL[elements/*]
    LAY[layout/*] --- MAP[map/*]
  end
  UPG --> APPX[App.tsx<br/>shell router]
  TICK --> UPG
  APPX --> VM --> SCR
  APPX --> LAY
  SCR -- dispatch(action) --> UPG
```

`App.tsx` (~240 lines) wires `usePersistentGame`, `useCentralizedTick`, `buildKnownMapView`, `resolveHelpText`, `useContractsShell`, `useCopilotSession`, `computeRouteSummary`, `useRouteHandlers`, and the renderers in `src/app/{renderScreens,renderPhases,renderShell,renderWelcomeBack}.tsx`. It owns drawer state (`DrawerState`, `DrawerTabId`) and the help bar.

### 3.2 Where things live

| Concern                       | Files (verified)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine state, actions         | `src/engine/gameStateMachine.types.ts` (`GameState`, `GamePhase`, `GameAction`), `gameStateMachine.ts` (reducer + `createInitialGameState`), `.transitions.ts`, `.transit.ts`, `.orbits.ts`, `.contracts.ts`                                                                                                                                                                                                                                                                                                              |
| Pirates                       | `src/engine/pirates.ts` (`isAmbushPending`, `computePirateToll`, `PIRATE_EDGE_RATE`), `gameStateMachine.transit.ts` (`handleTriggerPirateAmbush`, `handleCancelHop`), seeding in `universeGenerator.ts` (~L356), `mapTypes.ts` (`RouteEdge.hasPirates`)                                                                                                                                                                                                                                                                   |
| Map, fog, probes              | `starMapDiscovery.ts` (`getKnownUniverseSubgraph`, `getEdgeTravelMetrics`), `routeEngine.ts` (`computeRouteSummary`), `probeEngine.ts`, `probe.types.ts`, `systemOrbitLayout.ts`                                                                                                                                                                                                                                                                                                                                          |
| Contracts, mining, offline    | `contractEngine.ts`, `gameStateMachine.contracts.ts`, `mining.ts`, `offlineProgression.ts`, `milestoneTracker.ts`                                                                                                                                                                                                                                                                                                                                                                                                         |
| The solver / bot (**moving**) | Today: `src/engine/endgameSimulation.test.ts` (1,520 lines). **E1 is moving it to `playkit/autopilot`** (production code cannot import tests) and the test will import it. Pre-move names, which E1 may rename: `hintWeight`, `scoreHintTarget`, `bestHintTarget`, `nearestUnscanned`, `chooseDestination`, `contractGoal`, `shortestPaths`, `pathTo`, `solveNextActionWithReason`, `PHASE_DECIDERS`, `UNSAFE_SYSTEM_SCORE_FACTOR = 0.7`                                                                                  |
| App shell / view-models       | `src/App.tsx`, `src/app/*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Hooks                         | `src/hooks/`: `usePersistentGame`, `useCentralizedTick`, `useRouteHandlers`, `useStarMapViewport`, `useMediaQuery`, `useCopilotSession`, `useDesktopPrefs`, `useGripperDrag`, `useOrbitViewport`, `usePwaUpdate`, …                                                                                                                                                                                                                                                                                                       |
| Lib (non-engine helpers)      | `src/lib/`: `game.ts` (formatters, rarity, cycle durations), `hudFormat.ts`, `hudStats.ts`, `hudTitle.ts`, `hudTooltips.ts`, `phaseLabels.ts`, `helpText.ts`, `copilot*.ts`, `market.ts`, `contractView.ts`, `knownMap.ts`, `probeView.ts`, `achievements.ts`, `featureFlags.ts`, `persistence.ts`, `records.ts`, `noop.ts`, `elements.ts`                                                                                                                                                                                |
| Elemental design system       | `src/components/elements/`: `ActionButton`, `StatusBadge`, `InputControls(Namespace)`, `Stepper`, `DropdownAndMenu`, `Tabs`, `ProgressMeter`, `ModalSheet`, `CadenceClickerButton`, `HelpBar`, `Tooltip`                                                                                                                                                                                                                                                                                                                  |
| Screens                       | `src/components/screens/`: `InstallScreen`, `StarSystemScreen` (+`StarSystemOrbitView`, `StarSystemActionDock`), `SpaceportWelcomeScreen`, `SpaceportMarketScreen`, `StarTravelScreen`, `PirateScreen`, `PirateLossScreen`, `OrbitingScreen`, `LandingScreen`, `MiningScreen` (+`MiningCycle`), `UnsafeRecoveryScreen`, `VictoryScreen`, `WelcomeBackModal`, `BodyInfoCard`, `OrbitBodyMarker`; contracts in `src/components/contracts/` (`SpaceportJobBoardScreen`); probes in `src/components/probes/`                  |
| Layout / HUD                  | `src/components/layout/`: `Screen` (column `max-w-[430px] lg:max-w-2xl xl:max-w-none`; `DESKTOP_DECK_QUERY = '(min-width: 1280px)'`), `DesktopDeck`, `DockedConsoleTabs`, `BottomDrawer`, `DrawerGripper`, `SplitDivider`, `StatusBar`, `ScreenParts`, `DesktopSettings`; `drawer/` (`NavTab`, `CargoTab`, `ChatTab`, `LogTab`, `GameTab`, `DebugTab`, `AchievementsTab`, `ElementCodex`, `DrawerTabTrigger`, `tabMeta.ts`, `drawerPanels.tsx`); HUD in `src/components/game/` (`TopHudBar`, `HudChips`, `CargoHoldList`) |
| Map                           | `src/components/map/`: `StarMapCanvas`, `StarNodeLayer`, `StarNodeLabel`, `RouteEdgeLayer`, `RouteEdge`, `PirateAmbushPanel`, `ProbeMarkerLayer`, `MapModeSwitcher`, `ZoomControls`, `RecenterButton`, `TransitMarker`, `StarStatusRings`, `MapGlyph`; route drawer UI in `src/components/drawer/` (`RouteTab`, `RouteActionDock`)                                                                                                                                                                                        |
| Design tokens                 | `src/index.css`, `@theme inline` block (see §7.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Tests                         | Unit/integration `*.test.ts(x)` beside the code; e2e `tests/e2e/*.spec.ts` + `tests/e2e/helpers/` (`seedIndexedDb.ts`, `layoutAudit.ts`, `drawer.ts`, `hud.ts`, `phaseScenarios.ts`, `universe.ts`); Storybook e2e via `playwright.storybook.config.ts`                                                                                                                                                                                                                                                                   |

### 3.3 How a new piece of state travels end to end

1. Add the field to `GameState` (`gameStateMachine.types.ts`) — optional only if old saves can omit it.
2. Initialise it at **every** initial-state site (`gameStateMachine.ts`, `gameStateMachine.transitions.ts`; grep an existing field such as `probeChartedEdgeIds: []`).
3. Mutate it only inside a reducer handler or a pure helper the handler calls; add a `GameAction` if the UI must change it.
4. Add a `with<Name>Defaults` function in `src/lib/persistence.ts` and chain it; extend `isValidGameState` if it validates shape.
5. Add reducer tests, a persistence test that loads a save **without** the field, and — if the field affects bot behaviour — keep the bot basket (`endgameSimulation.test.ts`, wherever E1 leaves it) green on all 10 seeds.
6. Expose it to the UI via `src/app/viewModels.ts` / a hook; pass it down as props.
7. Log it if appropriate (`stateLogger.ts`, `components/layout/drawer/logDiffMessages.ts`).

### 3.4 Existing helpers you must reuse (do not re-invent)

| Need                  | Already exists                                                                                                                                                                                                     | Gap                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Credits / durations   | `formatCredits`, `formatDuration`, `formatRemainingTime` in `src/lib/game.ts`; `formatHudNumber` in `src/lib/hudFormat.ts`                                                                                         | **No whole-EN formatter** (only `formatHudEnergy(energy): number` in `hudTitle.ts`). |
| Offline report        | `OfflineSummary` / `OfflineResolution` / `formatElapsedDurationDHMS` in `offlineProgression.ts`; `WelcomeBackModal`, `renderWelcomeBack.tsx`, `resolveWelcomeBackLine1`, `toWelcomeBackExpired` in `viewModels.ts` | Summary lacks "what is waiting" and "best next action".                              |
| Game clock            | `GameState.elapsedSeconds`                                                                                                                                                                                         | None — do **not** add `playTimeSeconds`.                                             |
| Colour roles          | `--color-success/-bg/-border`, `--color-warning/…`, `--color-danger/…`, `--color-rarity-{common,uncommon,rare,epic,legendary}` in `src/index.css`; `RARITY_COLORS`, `RARITY_BG` in `src/lib/game.ts`               | A _rule_ for where each is used (WI-02).                                             |
| Pirate toll           | `computePirateToll(cargo)` in `src/engine/pirates.ts`                                                                                                                                                              | Not surfaced to the UI before the ambush.                                            |
| HUD data              | `resolveHudStats`, `resolveHudTitle`, `resolveHudRegenLabel`, `HudStats` (`hudStats.ts`, `hudTitle.ts`)                                                                                                            | Time-to-full, max energy and a Next strip.                                           |
| Help text             | `src/lib/helpText.ts` (static per phase), `lib/copilotOnboardingPlanner.ts` (`NEXT_STEP` per phase, `hubNextStep`)                                                                                                 | State-aware objective.                                                               |
| Contract view helpers | `src/lib/contractView.ts`: `buildDeliveryItems`, `readyDeliveries`, `DISTANCE_TIER_LABELS`, `DEADLINE_BUCKET_LABELS`, `formatDeadlineLabel`                                                                        | CR/EN and feasibility.                                                               |
| Market data           | `getPortMarket`, `PortPrice`, `PortMarket` in `src/lib/market.ts` (each price has `symbol`, `name`, `bid`, `ask`)                                                                                                  | A baseline to compute "vs average" (use `getElementBySymbol(symbol).baselineValue`). |

---

## 4. Ground truth, solver, and corrections

### 4.1 The solver is the player's mental model

The headless bot decides in this order: **(1)** deliver any contract it can, **(2)** go to the revealed system with the best `(undiscovered rarity weight × safety factor) ÷ (energy cost + 1)` (`UNSAFE_SYSTEM_SCORE_FACTOR = 0.7`), **(3)** once the current system is scanned, go to the nearest unscanned frontier, **(4)** otherwise scan in place, **(5)** arbitrage to buy missing rare elements, **(6)** always evade pirates. Each of these is a question the player asks on every check-in; none has a UI answer today.

| Bot decision                      | Player question                   | UI today                    | Plan                                                  |
| --------------------------------- | --------------------------------- | --------------------------- | ----------------------------------------------------- |
| Deliver a contract here?          | "Anything to hand in?"            | Job Board button, no signal | Ready badge + active-contract card (WI-06, WI-14)     |
| Best next system by hint ÷ energy | "Where should I go?"              | Identical dotted circles    | **Next** strip + "Where next?" advisor (WI-05, WI-13) |
| Scan the frontier                 | "What is out there?"              | Frontier ring, no hint      | Typed nodes, lenses, ★ tags (WI-12)                   |
| Buy missing rare elements         | "What do I still need at market?" | Nothing                     | ★ New-to-Codex flag (WI-10)                           |
| Evade pirates                     | "Is this lane safe?"              | Invisible until ambushed    | Risk lens, stakes line, lane memory (WI-11, WI-12)    |

### 4.2 The one architectural prerequisite — now an external dependency (E1)

The solver's target-selection lives **inside a test file** (`endgameSimulation.test.ts`), and the report asks for "one selector shared by the bot and the UI". The first draft of this plan said to extract the pure parts into `src/engine/`. **That is superseded.** A parallel workstream (**E1**) is moving the whole solver into **`playkit/autopilot`**, because production code cannot import test files, and is amending `CLAUDE.md` from "the bot plays using only the engine" to "engine + playkit".

Consequences for this plan:

- **We build on E1; we do not duplicate it.** WI-04 becomes "UI advisor on top of `playkit/autopilot`": `rankDestinations`, `nextObjective` and `codexStatus` are _policy_ and belong with the autopilot; only pure state facts (`timeToFullEnergySeconds`, WI-11's lane risk) go in `src/engine`.
- **Layering.** Components still import neither the engine (beyond types/constants/render-math) nor playkit. `src/app` view-models and hooks call playkit and pass props down. The `playkit` layer's position and its depcruise/ESLint/knip rules are E1's job; UX PRs never edit those configs.
- **Production bundle.** Solver code now ships to players. Import only the advisor-sized pieces (no barrel that drags in the delivery-tour planner) and check `npm run check:bundle`.
- **A UI-driven autopilot becomes thinkable** (WI-19). The amended `CLAUDE.md` wording decides whether that is allowed; confirm with E1's owner before designing it.
- **Parity.** The 10-seed basket stays the safety net. E1 proves the move changed nothing; WI-04 adds a decision-point test that the UI advisor and the autopilot agree.

> Caveat (unchanged): the bot's `contractGoal` leans on bot-private caches and its delivery-tour planner (`botContractIds`, `jobsCache`, `planTour`). The UI advisor does **not** reimplement the tour planner: `nextObjective` gets its own small, documented contract rule (WI-04) and reuses whatever E1 exports.

### 4.3 Corrections to `UX_REVIEW.md` (this document supersedes it)

| #   | Report claim                                            | Reality in the repo                                                                                                                                                                                     | What to do                                                                                        |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | A13 "Credit sinks (ship upgrades …)"                    | **Forbidden** (§2.3).                                                                                                                                                                                   | Dropped. WI-19 offers compliant alternatives.                                                     |
| 2   | A5 needs a new `summarizeAway(before, after)`           | `OfflineSummary` already exists and `resolveOfflineProgression` returns it.                                                                                                                             | **Extend** `OfflineSummary`; do not add a parallel diff function.                                 |
| 3   | A12 needs a `playTimeSeconds` counter                   | `GameState.elapsedSeconds` is the persisted game clock.                                                                                                                                                 | Use `elapsedSeconds`.                                                                             |
| 4   | A2/C3 "add formatters" and "add semantic tokens"        | `formatCredits`/`formatDuration`/`formatRemainingTime`/`formatHudNumber` and `--color-success/warning/danger/rarity-*` already exist.                                                                   | Add only `formatEnergy`; _apply_ the tokens by role (WI-01, WI-02).                               |
| 5   | A1/C6 "fix critical `aria-valid-attr-value`"            | Known Radix tab-ID artefact; `tests/e2e/accessibility-app.spec.ts` disables the rule on purpose.                                                                                                        | Low priority. Real a11y gaps: `scrollable-region-focusable`, `color-contrast`, landmarks (WI-03). |
| 6   | A1 "`ModalSheet` renders the icon name `AlertTriangle`" | The literal text is in `src/stories/00-Elemental-UI/ModalSheet.stories.tsx` (~L101), **not** in the component.                                                                                          | Fix the story; also label the close button.                                                       |
| 7   | A3/A9 "the bot and the UI share a selector"             | True at review time the solver was private to a test file. It is now **being moved to `playkit/autopilot`** by E1 (production code can't import tests), with `CLAUDE.md` amended to "engine + playkit". | WI-04 builds the UI advisor on E1's module. Do **not** extract from the test file.                |
| 8   | A7 "knownPirateEdgeIds" is simple                       | It must not spoil `hasPirates` for unknown lanes, needs a migration, and interacts with probes.                                                                                                         | Specified in WI-11.                                                                               |

---

## 5. Master priority table, dependencies, milestones

Priority: **P0** = ship first (trust, legibility, orientation) · **P1** = the moments (reward, waiting, decisions) · **P2** = depth · **P3** = later. Size: **S** ≲ 1 day · **M** 2–4 days · **L** 1–2 weeks (including stories, tests and the full checklist).

| #     | Work item                                                               | Report ref    | Pri | Size | Engine / state change                                    | Viewport       | Depends on              | Milestone |
| ----- | ----------------------------------------------------------------------- | ------------- | --- | ---- | -------------------------------------------------------- | -------------- | ----------------------- | --------- |
| WI-01 | Trust & copy sweep                                                      | A1            | P0  | S    | none                                                     | both           | —                       | R1        |
| WI-02 | Type floor, number formatting, colour roles                             | A2, C1–C3     | P0  | S–M  | none                                                     | both           | WI-01                   | R1        |
| WI-03 | Desktop 1280×720, legibility, a11y baseline                             | B1, C6        | P0  | S    | none                                                     | desktop        | WI-02                   | R1        |
| WI-04 | UI advisor on top of `playkit/autopilot` (external dep. **E1**)         | §3.3/§9       | P0  | M    | playkit advisor; `timeToFullEnergySeconds` in the engine | —              | **E1**                  | R2        |
| WI-05 | Stable HUD + **Next** strip + 5-tab IA (05a HUD + tabs, 05b Next strip) | A3            | P0  | M    | none beyond WI-04 (05b)                                  | mobile (+desk) | WI-02; 05b needs WI-04  | R2        |
| WI-06 | Spaceport as a hub                                                      | A8            | P2  | S–M  | none                                                     | mobile         | WI-02                   | R2        |
| WI-07 | First-launch mission brief                                              | A11           | P2  | S    | none                                                     | mobile         | WI-02                   | R2        |
| WI-08 | Discovery moment (reveal card, cycle ring)                              | A4            | P1  | M    | `lastDiscovery` + `ACK_DISCOVERY`                        | mobile         | WI-02                   | R3        |
| WI-09 | Waiting & return (warp screen, away report)                             | A5            | P1  | M    | extend `OfflineSummary`                                  | mobile         | WI-05 (05b for the CTA) | R3        |
| WI-10 | Market redesign (list + bottom-sheet trade)                             | A6            | P1  | M    | none                                                     | mobile         | WI-02                   | R4        |
| WI-11 | Pirate lane intel (state, migration, selectors)                         | A7 (engine)   | P1  | M    | `knownPirateEdgeIds` + migration                         | —              | —                       | R4        |
| WI-12 | Map-first Star Chart, lenses, ambush stakes, loss teaching              | A7 (UI)       | P1  | L    | none beyond WI-11                                        | mobile         | WI-05, WI-11            | R4        |
| WI-13 | Codex advisor ("Where next?")                                           | A9            | P2  | M    | none beyond WI-04                                        | mobile         | WI-04, WI-05            | R4        |
| WI-14 | Job board v2 (CR/EN, feasibility, active tray)                          | A10           | P2  | M    | none                                                     | mobile         | WI-02                   | R4        |
| WI-15 | Command Deck v2 + tablet breakpoint                                     | B2, B6        | P1  | L    | none                                                     | desktop/tablet | WI-05, WI-12            | R5        |
| WI-16 | Market table + job-board table (desktop)                                | B3, B4        | P1  | M    | none                                                     | desktop        | WI-10, WI-14            | R5        |
| WI-17 | Keyboard & pointer                                                      | B5            | P2  | S–M  | none                                                     | desktop        | WI-15                   | R5        |
| WI-18 | Victory as a trophy + safe replay                                       | A12           | P2  | S–M  | none                                                     | both           | WI-01                   | R6        |
| WI-19 | New mechanics that fit the rules                                        | A13 (revised) | P3  | L    | yes (per idea)                                           | both           | WI-05, WI-09            | R6        |
| WI-20 | Desktop extras                                                          | B7            | P3  | M    | none                                                     | desktop        | WI-15                   | R6        |

```mermaid
flowchart LR
  WI01[WI-01 Trust & copy] --> WI02[WI-02 Type & colour]
  WI02 --> WI03[WI-03 Desktop legibility]
  WI02 --> WI05[WI-05 HUD + Next + 5 tabs]
  E1[["E1 external: solver moves to playkit/autopilot"]] --> WI04[WI-04 Advisor on playkit/autopilot]
  WI04 --> WI05
  WI04 --> WI13[WI-13 Codex advisor]
  WI05 --> WI09[WI-09 Waiting & return]
  WI05 --> WI12[WI-12 Map-first chart]
  WI11[WI-11 Pirate intel] --> WI12
  WI05 --> WI13
  WI02 --> WI06[WI-06 Spaceport hub]
  WI02 --> WI07[WI-07 Mission brief]
  WI02 --> WI08[WI-08 Discovery moment]
  WI02 --> WI10[WI-10 Market]
  WI02 --> WI14[WI-14 Job board]
  WI10 --> WI16[WI-16 Desktop tables]
  WI14 --> WI16
  WI05 --> WI15[WI-15 Command Deck v2]
  WI12 --> WI15
  WI15 --> WI17[WI-17 Keyboard]
  WI15 --> WI20[WI-20 Desktop extras]
  WI01 --> WI18[WI-18 Victory]
  WI05 --> WI19[WI-19 Mechanics]
  WI09 --> WI19
```

> **Packaging note.** WI-04 is a separate work item but **ships inside the WI-05b PR** (two commits), because `knip:prod` rejects exports that only tests use (§6 packaging rules). WI-04 is **blocked on external dependency E1**.

> **External dependency E1 — solver → `playkit/autopilot`, `CLAUDE.md` → "engine + playkit".** Another workstream owns it; nothing exists in the repo yet (no `playkit` path on `main` or any remote branch when this was written). **Sequencing while E1 is open:** build WI-01 → 02 → 03, then WI-06, 07, 08, 10, 11 and 14 (none need the solver), and **WI-05a** (HUD, 5 tabs, `⋯` menu, time-to-full). When E1 has merged (check: `playkit/autopilot` on `main`, the amended `CLAUDE.md`, a `playkit` layer in the depcruise/ESLint config), build **WI-04 + WI-05b** (Next strip), then the away-report CTA (WI-09), ★ map tags (WI-12a) and the advisor (WI-13). **Do not write a second copy of the solver's scoring to avoid waiting.**

**Milestones.** **R1 Trust & legibility** (WI-01–03) → **R2 Orientation** (WI-04–07) → **R3 Reward & waiting** (WI-08–09) → **R4 Decision tools** (WI-10–14) → **R5 Desktop deck v2** (WI-15–17) → **R6 Polish & mechanics** (WI-18–20). WI-11 has no UI dependency and can be built in parallel with R1 by a second agent. WI-04 is blocked on E1 (see the note above).

**Not recommended** (carried over from the report): a mandatory tutorial wall; timers that punish short sessions; replacing the periodic-table metaphor; a new visual identity; hiding the energy economy.

---

## 6. Work items (in build order)

**Packaging rules that apply to every item**

- **One WI = one Draft PR** (split further only where noted). Branch name `ux/wi-NN-short-name`.
- **`knip:prod` trap.** Exports used only by tests are flagged as dead code. Land a new engine/lib export **in the same PR as its first real (app) consumer**. This is why **WI-04 ships inside the WI-05b PR** (two commits: 1 advisor on `playkit/autopilot` + parity test, 2 Next strip). The same applies to any selector you add later.
- **Update labels everywhere in one PR.** Renaming a button label touches unit tests, stories, `FEATURE_REGISTRY` labels, help text and e2e specs; §8.1 lists the known dependents.
- **UI PRs need before/after screenshots** attached with `gh --attach` (390×844 and 1280×800), produced with the `seedGameRun` helper (`tests/e2e/helpers/seedIndexedDb.ts`); each image must show the HUD screen name. Never commit them.
- **Dispatch, don't decide.** If you find yourself writing `if (…) setSomething` that changes game outcomes in a component, stop: it belongs in the engine.

---

### WI-01 · Trust & copy sweep — **P0 · S · no engine** (report A1; App. A #1–9, #14 partly)

**Goal.** Remove the small defects that make the game feel unfinished: raw floats, `−0` rows, inconsistent names, truncated titles, an un-confirmed destructive action, a stray control, a mis-rendered story.

**Why it matters.** Highest perceived-quality gain per line changed; it unblocks every other item (stable copy, one confirm pattern).

**Prototype.** `img/after/f1-foundations.png` (copy and naming panel). **Before:** `img/before/m-low-energy.png`, `m-pirate-loss.png`, `m-warp.png`, `m-victory.png`, `m-market.png`.

**Current code (verified).**

- Raw float: `src/components/drawer/RouteActionDock.tsx` (`Insufficient Energy (Need ${summary.energyShortfall} EN · Max ${maxEnergy})`), `src/components/screens/SpaceportWelcomeScreen.tsx` (`Insufficient Energy (Need ${energyShortfall} EN)`), `src/components/screens/StarSystemActionDock.tsx` (same). `energyShortfall` is computed in `src/engine/routeEngine.ts` (`totalEnergyCost - currentEnergy`, fractional because lane lengths are fractional LY). The StarBot planners print it too: `src/lib/copilotFlightPlanner.ts`, `copilotInfoPlanner.ts`, `copilotRoutePlanner.ts`.
- `−0 EN`: `src/components/screens/PirateLossScreen.tsx` renders `Thrust Damage` / `-{damage} EN Thruster Damage` unconditionally.
- Naming: `Space Port` in `src/lib/hudTitle.ts` and `SpaceportMarketScreen.tsx` (`Back to Space Port`); `Set Route` in `RouteActionDock.tsx` (it dispatches the warp); `Accelerate Extraction` in `MiningScreen.tsx`.
- Un-confirmed destructive actions: `StarTravelScreen.tsx` (`✕ Cancel Hop (Emergency Drop)`, full-width red under the primary), `VictoryScreen.tsx` (`Start New Run`), `GameTab.tsx` (`New Run / Reset`). `handleCancelHop` (`gameStateMachine.transit.ts`) returns to the **origin**, keeps the energy already spent, clears the route and resets `ambushTriggeredThisLeg`.
- Truncating HUD titles: `src/lib/hudTitle.ts` `resolveHudTitle` builds `Pirate Ambush — Traveling to ${dest}`, `Cargo Lost Traveling to ${dest}`, `Unsafe Recovery…`.
- Stray chevron: `src/components/elements/DropdownAndMenu.tsx` renders the select **and** a separate overflow `ActionButton` (aria-label `Open actions`); used in `LogTab.tsx` and `SpaceportMarketScreen.tsx`.
- Story defect: `src/stories/00-Elemental-UI/ModalSheet.stories.tsx` contains the literal text `AlertTriangle` (an icon name rendered as text) and an unlabeled `×` button.

**Steps.**

1. **`formatEnergyNeeded(value: number): string`** in `src/lib/hudFormat.ts`: `Math.max(0, Math.ceil(value - 1e-9)).toLocaleString()` (round **up**: a need of 6.97 reads "7"). Use it in the three docks and the three StarBot planners. (Do not change `routeEngine`'s exact math; the engine keeps the fraction, the display rounds.)
2. **PirateLossScreen:** render the thruster-damage row only when `damage > 0`; render the cargo-lost row only when something was taken. (WI-12 rewrites the screen's content; this step is the minimal fix.)
3. **One name — "Spaceport".** Replace `Space Port` in `hudTitle.ts`, `SpaceportMarketScreen.tsx` (`Back to Spaceport`) and the registry label `market.leave-market`.
4. **`Set Route` → `Engage warp`** (`RouteActionDock.tsx`, registry `nav.engage-warp`, the comment in `drawerPanels.tsx`).
5. **`Accelerate Extraction` → `Tap to accelerate`** (`MiningScreen.tsx`, registry `mining.accelerate-extraction`, `helpText.ts`). Audit every `CadenceClickerButton label=` and align on one idiom (WI-09 renames the warp one, `Go Faster` → `Tap to go faster`).
6. **Confirm pattern.** Add a small `ConfirmAction` composition in `src/components/elements/ConfirmAction.tsx` (built on `ModalSheet`'s existing `title`, `description`, `primaryActionLabel`, `onPrimaryAction`, `secondaryActionLabel`, `onSecondaryAction`; **story first**: `src/stories/00-Elemental-UI/ConfirmAction.stories.tsx`). Props: `{ label, variant, title, description, confirmLabel, tone: 'danger' | 'default', onConfirm }` — it renders the trigger `ActionButton` itself and owns the open/closed state. It is used three times (Emergency drop, Victory, Game tab), so DRY justifies it.
   - **Emergency drop:** `StarTravelScreen.tsx` → `ActionButton variant="ghost"` labelled `Emergency drop…`; confirm text: _"Return to {origin}? Energy already spent on this leg is not refunded and your route is cleared."_ Confirm dispatches `CANCEL_HOP`.
   - **New run:** `VictoryScreen.tsx` and `GameTab.tsx` both go through the same confirm (_"This erases your current save and starts a new galaxy."_). Keep the label `Start New Run…` for now (WI-18 relabels it).
7. **HUD titles never truncate.** Shorten `resolveHudTitle` outputs to short phase names (`Pirate Ambush`, `Cargo Lost`, `Unsafe Recovery`) and keep the destination out of the title (WI-05 moves it to the context line). Keep the full text in the element's `title`/tooltip.
8. **`DropdownAndMenu`:** render the overflow trigger **only when actions are supplied** (read the component first; keep the `Open actions` label for the cases that still use it).
9. **Story fix:** render the real `AlertTriangle` icon component from `lucide-react`; give the close control `aria-label="Close"`.
10. Appendix A #19 (Storybook zoom buttons report `pointer-events: none`): check whether that is the intended disabled state; fix the story only if not.

**Persistence.** None.

**Tests.** Unit: `formatEnergyNeeded` (`6.976113333333341 → "7"`, `0 → "0"`, negative → `"0"`, `1000.2 → "1,001"`); each dock renders an integer for a fractional shortfall (assert `/\d+\.\d{2,}/` does **not** match); `PirateLossScreen` hides zero rows; `ConfirmAction` (opens, cancels, confirms once); `resolveHudTitle` outputs ≤ 24 characters for every phase. Update every test in §8.1 that references a renamed label. E2E: emergency drop now requires a confirm (`tests/e2e/uat-core-loops.spec.ts`, `chaos.spec.ts`, `accessibility-app.spec.ts`).

**Acceptance criteria.**

- No user-visible string anywhere matches `\d+\.\d{3,}`.
- `Space Port`, `Set Route`, `Accelerate Extraction` and `Cancel Hop` do not appear in `src/` user-facing strings or tests.
- Emergency drop and New Run need two deliberate taps; Emergency drop is not a full-width red button.
- No HUD title is ellipsised at 390 px in any phase (§8.4 snippet).
- The `AlertTriangle` text is gone from the story; the Market/Log dropdowns have no unlabeled button.

**Size / PR.** S, one PR. **Risks.** Mass label renames break e2e selectors: grep before and after (§8.1).

---

### WI-02 · Type floor, number formatting, colour roles — **P0 · S–M · no engine** (A2, C1–C3)

**Goal.** Raise legibility from "71 % of text ≤ 11 px" to a 12 px floor on mobile (13 px on desktop) and make colour carry meaning.

**Prototype.** `img/after/f1-foundations.png`. **Evidence.** `UX_REVIEW.md` Appendix B.

**Current code.** Tokens in `src/index.css` (`@theme inline`; `--font-sans`, `--font-mono`, `--radius-*`, `--color-*`). Text sizes are bare Tailwind classes or arbitrary values (`text-[9px]`, `text-[10px]`, `text-[11px]`, e.g. `DrawerTabTrigger.tsx` `text-[11px]`, HUD chips 10/11 px).

**Steps.**

1. **Type tokens.** In `src/index.css` define role tokens and responsive overrides, e.g. `:root { --type-label: 12px; --type-body: 14px; --type-title: 17px; --type-display: 26px; }` and `@media (min-width: 1280px) { :root { --type-label: 13px; --type-body: 14px; --type-title: 16px; --type-display: 22px; } }`, exposed to Tailwind in `@theme inline` as `--text-label`, `--text-body`, `--text-title`, `--text-display` (utilities `text-label` etc., with matching `--text-*--line-height`).
2. **Migrate** every `text-[Npx]` / `text-xs` (12) below the floor in `src/components/**` and `src/app/**` to the role tokens. Mono micro-copy (`Combo: 0x · Per tap: 1 unit`, `[FRONTIER]`, edge labels `4.6 LY · 5m`) goes to `text-label`. **Leave `TopHudBar`/`HudChips` for WI-05** by listing them in an explicit allowlist (below).
3. **Colour roles** (use the existing tokens, never raw colours):

| Role              | Token                                     | Use for                                                       | Never for              |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------- | ---------------------- |
| Action / selected | `primary`                                 | The one primary CTA per screen, selected tab/pill, focus ring | Counts, tiers, success |
| Success / safe    | `success`, `success-bg`, `success-border` | Safe system/lane, ✓ ready, gains, "arrive with N EN"          | Decoration             |
| Caution           | `warning` (+`-bg`, `-border`)             | Low energy, deadline soon, unsafe system, unknown lane risk   | Primary actions        |
| Danger            | `danger`/`destructive`                    | Pirates, losses, destructive confirms, expired                | Anything non-hostile   |
| Rarity ramp       | `rarity-common … rarity-legendary`        | **Element tiles only**                                        | UI chrome              |
| Neutral           | `muted`, `muted-foreground`, `border`     | Labels, counts, tiers, helper text                            | —                      |

4. **`StatusBadge` tones.** Read `src/components/elements/StatusBadge.tsx`; make sure it exposes `neutral | action | success | caution | danger` (add missing tones with a story update). Re-tone badges that currently use cyan for counts/tiers (neutral) or success (success).
5. **Disabled contrast.** `ActionButton` disabled state must reach 4.5:1 for its label (Appendix C: disabled buttons are low contrast); fix in the component + story.
6. **Source guard test.** Add `src/test/typeFloor.test.ts` that scans `src/components/**` and `src/app/**` (excluding `*.stories.tsx`, `*.test.tsx`) for `text-\[(\d+)px\]` with a value `< 12` and fails, with `TYPE_FLOOR_ALLOWLIST = ['components/game/TopHudBar.tsx', 'components/game/HudChips.tsx']` that WI-05 must empty. (This is a source scan, not a pixel snapshot.)

**Persistence / engine.** None.

**Tests.** The guard test; `browser-controls.spec.ts` geometry contracts at 390×844 (no horizontal overflow, ≥ 44 px controls, ≥ 300×300 map) must stay green; run `layout-audit.spec.ts`. Add the §8.4 audit as a Playwright test that asserts **≤ 10 % of mobile text nodes are < 12 px** outside the allowlisted HUD.

**Acceptance criteria.**

- §8.4 audit on the 22 seeded states at 390×844: share of text nodes < 12 px drops from **71 %** to **≤ 10 %** (≤ 5 % after WI-05).
- No new horizontal overflow; no tap target regressions (orbit bodies remain 44×44).
- Cyan appears only for action/selected; ✓/safe is green; caution amber; danger red; rarity colours only on element tiles (spot-check Market, Job Board, Cargo, Codex).

**Size / PR.** S–M, one PR. **Risks.** Larger text overflows tight rows (market rows, drawer tabs): fix by wrapping or restructuring, **never** by shrinking text. Check at 390 and 360 px widths.

---

### WI-03 · Desktop 1280×720, legibility, a11y baseline — **P0 · S** (B1, C6)

**Goal.** Make the ≥ 1280 px deck usable at 1280×720 and clear the real axe findings.

**Current code.** `src/components/layout/Screen.tsx` (`DESKTOP_DECK_QUERY = '(min-width: 1280px)'`), `DesktopDeck.tsx`, `DockedConsoleTabs.tsx`, `DesktopSettings.tsx`, `src/components/drawer/RouteTab.tsx` (route "Remove" buttons are 24×30 px), `tests/e2e/desktop-layout.spec.ts`, `desktop-button-width.spec.ts` (buttons are capped at 288 px by PR #92 — keep that).

**Steps.**

1. **Console fits at 720 px tall:** give the docked console a `min-h-0` flex chain and an internal `overflow-y-auto` with a bottom fade; nothing clips.
2. **Keyboard-focusable scroll regions** (axe `scrollable-region-focusable`, 15/21 desktop states): every scrollable container gets `tabIndex={0}`, `role="region"` and an `aria-label`; add a `focus-visible` ring.
3. **De-duplicate:** contracts appear in both the Job Board pane and the console. While the Job Board screen is active, the console contracts section is collapsed; the route is shown on the map **or** in the route panel, not both (read `DockedConsoleTabs.tsx` to choose the tab that hides).
4. **Hit areas:** route `Remove <system>` buttons ≥ 32×32 px (padding, not a bigger icon).
5. **`color-contrast`** (4 desktop states): run axe on 1440×900, fix the offending tokens/components (likely disabled buttons and muted labels).
6. **Landmarks and heading:** wrap the shell in `<main>`; make the HUD title the page `h1` (or add a visually hidden `h1` = phase title) to clear `page-has-heading-one` and `region`.
7. **Do not chase `aria-valid-attr-value`** (known Radix tab-ID artefact; §4.3 #5). Leave the e2e suppression in place.

**Tests.** `desktop-layout.spec.ts`: at 1280×720 the console's bottom edge ≤ viewport height and its scroll region is reachable by keyboard; axe scan on the 21 desktop states reports **no serious/critical** other than the suppressed rule.

**Acceptance criteria.** The tap-target audit shows no desktop target < 28 px; axe `scrollable-region-focusable` and `color-contrast` counts are **0**; contracts appear once per screen.

**Size / PR.** S, one PR. **Risks.** Adding `<main>`/`h1` can change e2e role selectors (`getByRole('heading')`): run all e2e.

---

### WI-04 · UI advisor on top of `playkit/autopilot` — **P0 · M · playkit + one small engine helper** · **blocked on external dependency E1** (ships inside the WI-05b PR)

> **What changed (2026-12-08).** An earlier draft told you to _extract_ the solver's selectors from `endgameSimulation.test.ts` into `src/engine/`. **Superseded.** A parallel workstream (**E1**) is moving the whole solver into **`playkit/autopilot`** because production code cannot import test files, and is amending `CLAUDE.md` from "the bot plays using only the engine" to "engine + playkit". **Do not extract or copy anything from the test file yourself**; it would collide with E1. Build on E1's module.

**Goal.** One definition of "what is the best next move", used by the autopilot/bot **and** by the UI. Enables the Next strip (WI-05b), the advisor (WI-13) and Codex hints (WI-08, WI-13).

**What this plan needs from E1 (the contract).** If E1's API differs, adapt this WI. If something is missing, ask E1's owner to export it; do not re-derive it here.

| #   | Need from `playkit/autopilot`                                                                                                                                                                                                                                                                      | Why                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| N1  | Exported, pure, deterministic scoring over the **known** subgraph: hint weight, `scoreHintTarget` = `weight × (Unsafe ? UNSAFE_SYSTEM_SCORE_FACTOR (0.7) : 1) ÷ (energyCost + 1)`, best target, nearest unscanned, shortest known path (energy cost + node ids). Ties broken by node id ascending. | `rankDestinations` must be built from these, never from a copy. |
| N2  | No React, DOM, `Date`, `Math.random`, and no imports from test files; same purity as the engine.                                                                                                                                                                                                   | It now ships in the production bundle.                          |
| N3  | Importable from `src/app` and `src/hooks`, not from `src/components` (depcruise/ESLint layer set by E1).                                                                                                                                                                                           | Components may not import the engine or playkit.                |
| N4  | An advisor-sized entry point (named exports, no barrel that pulls in the delivery-tour planner).                                                                                                                                                                                                   | `npm run check:bundle` budget (gzipped JS ≤ 350 KB).            |
| N5  | `knip.production.json` treats `playkit/autopilot` as production code.                                                                                                                                                                                                                              | Otherwise `knip:prod` flags the module or its consumers.        |
| N6  | The bot basket (10 seeds) stays green, and E1 documents how it proved the move changed no decision (decision-trail hash).                                                                                                                                                                          | Parity.                                                         |

**Pre-move names, for orientation only** (in `src/engine/endgameSimulation.test.ts`; E1 may rename them, so search by behaviour): `RARITY_WEIGHT`, `weightOf`, `undiscoveredSymbols`, `hintWeight`, `scoreHintTarget`, `bestHintTarget`, `nearestUnscanned`, `chooseDestination`, `buildAdjacency`, `shortestPaths`, `pathTo`, `knownSubgraph`, `UNSAFE_SYSTEM_SCORE_FACTOR = 0.7`. `StarNode.resourceHints` (string[] of element symbols) is the per-system hint list; `getKnownUniverseSubgraph` and `getEdgeTravelMetrics` live in `src/engine/starMapDiscovery.ts`.

**Where each new piece goes.**

| Piece                                              | Location                                             | Why                                                                          |
| -------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `rankDestinations`, `nextObjective`, `codexStatus` | `playkit/autopilot` (an advisor module, E1's layout) | _Policy_ ("what should happen next"), the same family as the autopilot.      |
| `timeToFullEnergySeconds`                          | `src/engine`                                         | A rule about state (regen constant); no policy. May land earlier, in WI-05a. |
| `laneRisk`, `routeRisk` (WI-11)                    | `src/engine`                                         | Pure state facts.                                                            |
| `describeObjective` (display strings)              | `src/lib/objectiveCopy.ts`                           | UI copy never lives in engine or playkit.                                    |
| View-model                                         | `src/app`                                            | Calls playkit + lib and passes props down; components import neither.        |

**Design** (paths shown as `playkit/autopilot/advisor.ts`; use E1's real layout).

```ts
// playkit/autopilot/advisor.ts
export interface DestinationScore {
  readonly nodeId: string;
  readonly score: number; // weight × safetyFactor ÷ (energy + 1), from E1's scoring
  readonly weight: number; // rarity-weighted undiscovered hints
  readonly newSymbols: readonly string[]; // undiscovered hints at that node
  readonly energyCost: number; // cheapest known path, in EN
  readonly safety: 'Safe' | 'Unsafe';
  readonly path: readonly string[]; // node ids from current location
}
export function rankDestinations(state: GameState, limit?: number): readonly DestinationScore[]; // score desc, id asc
export function codexStatus(
  state: GameState
): Readonly<Record<number, 'discovered' | 'hinted' | 'unknown'>>;

// src/engine (state fact, not policy)
export function timeToFullEnergySeconds(state: GameState): number | null; // null while regen is 0 (mining)
```

```ts
// playkit/autopilot/objective.ts
export type Objective =
  | { kind: 'EVADE_PIRATES' }
  | { kind: 'COMPLETE_CONTRACT'; contractId: string }
  | { kind: 'MINE'; bodyId: string; newSymbols: readonly string[] }
  | { kind: 'SCAN_BODY'; bodyId: string; newSymbols: readonly string[] }
  | {
      kind: 'TRAVEL_TO';
      nodeId: string;
      reason: 'CONTRACT' | 'CODEX_HINT' | 'FRONTIER';
      newSymbols: readonly string[];
      energyCost: number;
    }
  | { kind: 'SCAN_SYSTEM' }
  | { kind: 'ARRIVING'; nodeId: string; secondsLeft: number }
  | { kind: 'WAIT_FOR_ENERGY'; needed: number; seconds: number }
  | { kind: 'EXPLORE_FREELY' }; // endless mode / nothing left to chase
export function nextObjective(state: GameState): Objective;
```

`nextObjective` is **structured data only**. Display strings live in `src/lib/objectiveCopy.ts` (`describeObjective(objective, names) → { title, detail, cta }`) and the `src/app` view-model, never in playkit or the engine.

**Priority inside `nextObjective`** (mirrors §4.1, made phase-aware): in `PIRATE_ENCOUNTER` → `EVADE_PIRATES`; at a port with a deliverable contract → `COMPLETE_CONTRACT`; in orbit/landed with undiscovered hints on the selected body → `SCAN_BODY`/`MINE`; in transit → `ARRIVING`; else the top `rankDestinations` entry → `TRAVEL_TO` (reason `CODEX_HINT`), or the nearest unscanned system if the current one is scanned (`FRONTIER`); if energy is short for the chosen leg → `WAIT_FOR_ENERGY`. A contract destination outranks a hint target **only** when the contract is pursuable (cargo covers it and its deadline can still be met by path time); keep this rule small and documented — the autopilot's full delivery-tour planner stays E1's.

> **Option B to evaluate first.** If E1 keeps structured reasons on the autopilot's decisions (the pre-move code returns `{ action, reason }` from `solveNextActionWithReason`), consider deriving `Objective` from the autopilot's _next decision_ instead of keeping a parallel priority list: fewer duplicated rules. The catch is that the bot's decisions are fine-grained (waits, trades, body selection) and sometimes differ from what a human wants coarse-grained. Default: the coarse `nextObjective` above, built from E1's exported primitives. Revisit if E1's API makes Option B cheap.

**Steps.**

0. **Gate.** Confirm E1 has merged: `playkit/autopilot` on `main`; `CLAUDE.md` says "engine + playkit"; the depcruise/ESLint/knip configs know the `playkit` layer. If not, **stop** and do the unblocked items (§5 sequencing), then rebase later. If the owner wants WI-05 earlier, ship **05a** (HUD, tabs, `⋯`, time-to-full) now and **05b** after E1, with no copy of the scoring.
1. Read E1's public API and map it to N1–N6. List the gaps and send them to E1's owner as requests for exports.
2. Implement `rankDestinations` **on top of E1's own scoring and path functions**. Invariant: `rankDestinations(s)[0]?.nodeId` equals E1's best-target function whenever that returns a node.
3. Add `timeToFullEnergySeconds` in `src/engine` (if WI-05a has not already).
4. Implement `nextObjective` and `codexStatus`; add `objectiveCopy.ts` and the `src/app` view-model.
5. Check the bundle (`npm run build && npm run check:bundle`): import only the advisor entry.

**Tests.** Advisor tests using `deepFreeze` (`src/test/deepFreeze`) to prove purity; determinism (same state → same ranking); tie-break by id; unsafe factor; fog-of-war (never ranks an unrevealed node); each `Objective` kind has a fixture state built with the real reducer; `timeToFullEnergySeconds` equals `(maxEnergy − energy) / (PASSIVE_SOLAR_REGEN_PER_MIN / 60)` and is `null` while mining. **Decision-point parity:** replay a seed with the autopilot and, at every navigation decision where no contract goal applies, assert that the autopilot's chosen hint target equals the top `rankDestinations` entry. The basket stays green.

**Acceptance criteria.** The scoring constants (`UNSAFE_SYSTEM_SCORE_FACTOR`, rarity weights, tie-break) are defined **once** (grep proves it); no component imports engine (beyond types/constants/render-math) or playkit; depcruise, ESLint, `knip` and `knip:prod` are green; `check:bundle` is within budget; every new export has an app consumer in the same PR.

**Size / PR.** M, **same PR as WI-05b**. **Risks.** E1 lands with a different API or layout than assumed; E1 slips (see the sequencing note in §5); bundle growth; two PRs touching the same config files (rebase on E1, never edit its configs).

---

### WI-05 · Stable HUD, **Next** strip, 5-tab IA — **P0 · M** (A3)

**Goal.** One persistent answer to "what now?" and a navigation model a thumb can learn: five tabs, a HUD that never changes height.

**Prototype.** `img/after/m02-hub-shell.png` (before/after). **Before:** `img/before/m-hub.png`.

**Current code.** HUD: `src/components/game/TopHudBar.tsx`, `HudChips.tsx`; data `src/lib/hudStats.ts` (`resolveHudStats`, `HudStats`: contractCount, cargoElementCount, routeLeg, bodyName, routeSynopsis, mining, codex), `hudTitle.ts`, `hudTooltips.ts`, `hudFormat.ts`. Navigation: `src/components/layout/BottomDrawer.tsx` (the tab bar is always visible; content expands upward; gripper/`SplitDivider`), tabs in `src/components/layout/drawer/` (`NavTab`, `CargoTab`, `ChatTab`, `LogTab`, `GameTab`, `AchievementsTab` (labelled "Goals"), `DebugTab`), `tabMeta.ts` (`TAB_ICONS`, `TAB_LABELS`), `drawerPanels.tsx`, `DrawerTabTrigger.tsx` (`min-h-[44px]`, 11 px labels); `FEATURE_REGISTRY.drawerTabs`; drawer state and `HelpBar` wiring in `src/App.tsx`; static `helpText.ts`.

**Design.**

- **HUD (2 rows, constant height).** Row 1: place/screen title (the page `h1`, never truncated) + a muted context line (`Star system · Safe`, `Arriving Hertz · 2:57`) + a `⋯` overflow menu (`DropdownAndMenu`) that opens **Game** (save/export/import/new run) and **Developer** (Debug). Row 2: **labelled** chips — `3,425 CR`, `58/100 · 42m to full` (`paused` while mining; hidden when full), `47/118` (tap → Missions › Codex); contract count and probe count get text labels (not icon-only). Fixed height so nothing jumps between phases.
- **Next strip** (`ObjectiveStrip`, new elemental, story first): one line, ≥ 44 px tall, `NEXT  Scan Cantor b · 2 new Codex elements ›`. Content from `describeObjective(nextObjective(state))`. Tap = deep link: `COMPLETE_CONTRACT` → Missions; `SCAN_BODY`/`MINE` → select the body / focus the CTA; `TRAVEL_TO` → plot the route with the **existing** actions (`PLOT_ROUTE_NODE` along `DestinationScore.path`) and open Map. **It never engages warp by itself.** It replaces the static `helpText` sentence (Appendix A #14); the `HelpBar` keeps only alerts (probe notice, expired contracts).
- **Five tabs** `Here · Map · Hold · Missions · Comms`: `Here` = the drawer collapsed so the phase screen has the full height; `Map` = old **Nav** content (WI-12 enlarges it); `Hold` = **Cargo**; `Missions` = contracts + **Goals/Codex** (`AchievementsTab`, `ElementCodex`) with a count badge for ready deliveries; `Comms` = **Logs** (leftmost, the default) and **StarBot**, as two channel buttons; the open channel is primary and the other is secondary. **Game** and **Debug** leave the tab bar. Introduce `ShellTabId = 'here' | 'map' | 'hold' | 'missions' | 'comms'` and keep `DrawerTabId` for the panel components that still exist; update `FEATURE_REGISTRY.drawerTabs`/`controls` for every moved or renamed control.
- Desktop (≥ 1280): the docked console keeps its own tabs (WI-15 restructures them); the Next strip renders in the top bar.

**Steps.** (1) **05b only (needs E1):** the WI-04 commit. (2) **05b only:** `ObjectiveStrip` + story. (3) **05a:** HUD restructure + `HudStats` additions (`maxEnergy`, `timeToFullSeconds`, `contextLine`) with `formatHudNumber`/`formatDuration`. (4) Tab model: update `tabMeta.ts`, `BottomDrawer.tsx`, `drawerPanels.tsx`, App state, registry. (5) **First** update `tests/e2e/helpers/drawer.ts` (it centralises tab selection by label) and `helpers/hud.ts`, then fix the specs. (6) Empty `TYPE_FLOOR_ALLOWLIST` (HUD now ≥ 12 px).

**Persistence.** None (remembered tab, if any, is a per-viewer convenience in `localStorage` wrapped in try/catch).

**Tests.** HUD geometry: row heights identical in **all 13 phases** (loop `phaseScenarios`), `scrollWidth ≤ clientWidth` for title and chips at 390 and 360 px; `ObjectiveStrip` renders each `Objective` kind and dispatches the right actions (RTL); tab bar has exactly 5 `tab` roles, each ≥ 44 px tall with ≥ 12 px labels; Game/Debug reachable through `⋯`; Missions badge equals ready deliveries; no `helpText` sentence is rendered; update `BottomDrawer.test.tsx`, `NavTab.test.tsx`, `App.phases.test.tsx`, `drawer-height-toggle.spec.ts`.

**Acceptance criteria.** Next strip visible in every phase except `INSTALL_GATE`; one line at 390 px; tapping it never changes game state except plotting a route; HUD height constant; 5 tabs; the type-floor allowlist is empty and the audit shows ≤ 5 % of text < 12 px.

**Size / PR.** M (+ WI-04). If E1 has not merged, split: **05a** (HUD, tabs, `⋯` menu, time-to-full via `timeToFullEnergySeconds` — no solver needed) now, **05b** (WI-04 + Next strip) after E1. The static `helpText` sentence is replaced in 05b. **Risks.** Largest e2e churn of the plan (tab labels); the drawer's split/gripper behaviour must keep working (`drawer-height-toggle.spec.ts`); hiding Debug affects the `showWipFeatures` flow — keep it reachable.

---

### WI-06 · Spaceport as a hub — **P2 · S–M · no engine** (A8)

**Goal.** Make the port a place with clear next steps, not a probe shop.

**Prototype.** `img/after/m03-spaceport.png`. **Before:** `img/before/m-port.png`, `m-port-mid.png`.

**Current code.** `src/components/screens/SpaceportWelcomeScreen.tsx` (147 lines; the probe shop `ProbeSection` takes the first fold; four equal buttons), `src/components/probes/ProbeSection.tsx`/`ProbeBay.tsx`.

**Steps.** (1) A 2×2 grid of tiles — **Market** (`★ 2 for Codex`), **Job board** (`2 new`), **Star map**, **Probe bay** (collapsed, reuses `ProbeSection`) — built from `ActionButton` + `StatusBadge` in a small `HubTile` component (feature folder, not elemental). (2) An **active-contract card** on top when a delivery is ready (`readyDeliveries(buildDeliveryItems(state))` in `lib/contractView.ts`), with a **Deliver** button using the existing `COMPLETE_CONTRACT` flow. (3) One primary CTA **Undock to orbit** (`UNDOCK_TO_ORBIT`); `Continue route` remains when a route is active. (4) Badge counts come from a view-model in `src/app`: undiscovered market elements = `getPortMarket(...)` ∩ not in `discoveredElementIds`; new contracts = `getAvailableContractsForPort` minus accepted.

**Tests.** `SpaceportWelcomeScreen` tests for each tile + badge; probe bay collapsed by default and expandable; `uat-core-loops.spec.ts` (port flows) and `probes.spec.ts` updated.

**Acceptance.** First fold at 390×844 shows the active-contract card (when any), the four tiles and the CTA without scrolling; probes are one tap away; no tile < 44 px.

**Size / PR.** S–M. **Risks.** Probe e2e specs assume the shop is visible by default.

---

### WI-07 · First-launch mission brief — **P2 · S · no engine** (A11)

**Goal.** A new player learns the premise (118 elements), the three-step loop and the 1–3-minute rhythm before being asked to install anything.

**Prototype.** `img/after/m01-first-launch.png`. **Before:** `img/before/m-install-gate.png`.

**Current code.** `src/components/screens/InstallScreen.tsx` (71 lines), `COMPLETE_INSTALL { isStandalone, existingRun }`, control `install.later`. A standalone `WelcomeScreen.tsx` (`WELCOME_BRIEFING`, unrouted, `wip`) already holds some welcome copy and a "WelcomeBack preview" — **mine it for copy, then delete it** (and its registry entry/story) so `knip` stays green.

**Steps.** (1) Mission-brief card: premise, 3-step loop (Scan → Mine → Trade/Deliver), "mining continues while you're away", one **Begin mission** CTA (dispatches `COMPLETE_INSTALL` with the current flags). (2) The iOS install prompt becomes a soft, dismissible card beneath it; the Safari 7-day storage-wipe explanation moves into a **How?** `ModalSheet`. (3) Returning players (`existingRun`) skip the brief.

**Tests.** Renders brief for a new run, not for `existingRun`; **Begin mission** dispatches once; **How?** opens a sheet containing the storage warning; `uat-core-loops.spec.ts` first-launch path updated.

**Acceptance.** The word "118" and the loop appear on first launch; the install guidance is still reachable; no dead-end for non-iOS browsers.

**Size / PR.** S.

---

### WI-08 · Discovery moment — **P1 · M · small engine** (A4)

**Goal.** Make the win condition feel like winning: a reveal when an element is discovered for the first time, and a mining screen that shows time and progress.

**Prototype.** `img/after/m05-mining-discovery.png`. **Before:** `img/before/m-mining.png`, `m-mining-rare.png`, `m-orbit-scan.png`.

**Current code.** `src/components/screens/MiningScreen.tsx` (202 lines) + `MiningCycle.tsx` (25), `OrbitingScreen.tsx` (237), `LandingScreen.tsx`; cycle math in `src/engine/mining.ts` (`miningCycleSeconds`) with `GameState.miningProgressSeconds`; discovery happens in the `ADVANCE_MINING` handler and in `EXECUTE_TRADE` BUYs; `ModalSheet` exists; rarity colours in `lib/game.ts` (`RARITY_COLORS`, `RARITY_BG`).

**Engine / state.**

```ts
// GameState (optional so old saves load)
lastDiscovery?: { readonly symbol: string; readonly atomicNumber: number;
                  readonly source: 'MINING' | 'MARKET'; readonly atSeconds: number } | null;
// GameAction
| { type: 'ACK_DISCOVERY' }
```

Set `lastDiscovery` **only on the first discovery of an element** (not repeats), in the same handlers that already append to `discoveredElementIds`; `ACK_DISCOVERY` sets it to `null`. **Constraint: no handler may require `lastDiscovery` to be null** — the headless bot never acknowledges, and a later discovery simply overwrites it. A 118th discovery goes straight to `CODEX_VICTORY` (no reveal). Offline: extend `OfflineMinedResult` with `newlyDiscovered: boolean` so the away report (WI-09) can star it; no full-screen reveal for offline discoveries.

**Persistence.** `withDiscoveryDefaults` (→ `null`) chained into `toValidPersistedRun`; initialise at every initial-state site; reset on `RESET_NEW_RUN`.

**UI.**

- **`RevealCard`** (new elemental, story first): big element tile with rarity glow (`motion-safe:` animation only), name, period/group (not in `PeriodicElement`: derive them from `atomicNumber` with a small pure helper, reusing however `ElementCodex.tsx` already places cells), Codex counter `48 / 118`, the neighbouring tiles of its row, and a "next hinted element" line from `rankDestinations` (WI-04; omit the line if no hint). Buttons: **Keep mining** (`ACK_DISCOVERY`) and **View Codex** (`ACK_DISCOVERY` + open Missions › Codex). **Do not ship a Share button here** (WI-18 owns it; no stubs). Render it in a `ModalSheet` takeover variant (add the variant to `ModalSheet` with a story if it lacks one).
- **`CycleRing`** (new elemental, story first): SVG ring with `m:ss left in this cycle` (add `formatClock(seconds)` to `src/lib/game.ts` if no helper fits), driven by `miningProgressSeconds` ÷ `miningCycleSeconds`. A ring is a new primitive; do **not** hand-roll it inside the screen.
- Mining picker: a **New** `StatusBadge` on elements not yet in `discoveredElementIds`.
- A tall (≥ 72 px) thumb-zone **Tap to accelerate** (`CadenceClickerButton`) in the action dock.
- Scan in progress: ring + body card instead of an empty screen with a 4 px bar (Appendix A #13).
- Reduced motion: respect `prefers-reduced-motion`; no haptics (`navigator.vibrate` is unsupported in iOS Safari).

**Tests.** Reducer: sets on first discovery only; not on repeat; `ACK_DISCOVERY` clears; MARKET buy sets it; ignoring it never blocks other actions; old save without the field loads (`persistence.test`); the 10-seed bot basket stays green. UI: `RevealCard` shows for `lastDiscovery`, both buttons dispatch `ACK_DISCOVERY` once; `CycleRing` `aria` value text. **E2E risk:** the reveal blocks pointer events for flows that mine a new element — update `uat-core-loops.spec.ts` / `chaos.spec.ts` helpers to dismiss it.

**Acceptance.** First-time element → reveal; repeat element → none; no regression in bot win; mining screen shows a countdown ring; all new text ≥ 12 px.

**Size / PR.** M. **Risks.** Persistence migration; e2e overlay; do not tie any rule to the ack.

---

### WI-09 · Waiting & return — **P1 · M · no new engine** (A5)

**Goal.** Make the two dominant states — flying and coming back — worth looking at.

**Prototype.** `img/after/m06-warp.png`, `m09-away.png`. **Before:** `img/before/m-warp.png`, `m-welcome-back.png`.

**Current code.** `src/components/screens/StarTravelScreen.tsx` (131 lines; large mono `2 minutes, 57 seconds`, `Go Faster`, emergency drop), `WelcomeBackModal.tsx` (81), `src/app/renderWelcomeBack.tsx`, `viewModels.ts` (`resolveWelcomeBackLine1`, `toWelcomeBackExpired`), `offlineProgression.ts` (`OfflineSummary` already has `mined`, `arrivedAt`, `transitRemainingSeconds`, `energyRecharged`, `codexVictory`, `expiredContracts` with `depositCredits`).

**Steps.**

1. **Warp screen:** `Arrives in 2:57` **and** the clock time (computed in the `src/app` view-model from an injected `now`; display only — never in the engine), a **`LaneProgress`** track (origin ● — ship — ○ destination; new elemental composing `ProgressMeter`; story first), a **While you wait** card list (the contract served by this destination from `activeContracts`; destination hints **only if already visible on the player's map** — respect fog of war), primary **Tap to go faster** (rename of `Go Faster`: update `App.phases.test.tsx`, `ActionDocks.test.tsx`, `job-board.spec.ts`, `uat-core-loops.spec.ts`), and the WI-01 ghost **Emergency drop…**.
2. **Away report** (`WelcomeBackModal` → bottom-sheet report with four sections): **Finished** (arrived at X, mined N × Y ★ New), **Gained** (`+37 EN`), **Waiting** (ready deliveries via `readyDeliveries(buildDeliveryItems(resolution.state))`, `+228 CR`), **Lost** (expired contracts with forfeited `depositCredits`). The primary CTA is the **best next action**: `describeObjective(nextObjective(resolution.state))` (WI-04/05). If `codexVictory`, route to the victory flow.
3. **No new engine summary function** (§4.3 #2): the data is already in `OfflineSummary` + the resolved state; only add `newlyDiscovered` to `OfflineMinedResult` (WI-08).
4. **Notify on arrival is deferred** to WI-19 (needs push). Do not render a dead toggle.

**Tests.** View-model unit tests (clock time with an injected `now`; sections omitted when empty); `LaneProgress` aria (`role="progressbar"`, values); modal sections for fixtures (arrival, mining, expiry, mixed); `OFFLINE_WELCOME_BACK_THRESHOLD_MS` behaviour unchanged.

**Acceptance.** Warp screen has no empty area at 390×844; the away sheet fits without scrolling for the common case; every number is formatted; the CTA matches the Next strip.

**Size / PR.** M.

---

### WI-10 · Market redesign (mobile) — **P1 · M · no engine** (A6)

**Goal.** Answer "which of these do I still need, and is the price good?" and make trading a thumb-reach bottom sheet.

**Prototype.** `img/after/m04-market.png`. **Before:** `img/before/m-market.png`.

**Current code.** `src/components/screens/SpaceportMarketScreen.tsx` (137 lines; `DropdownAndMenu` select of `"{symbol} — {name} (bid N CR · ask N CR)"` + `ProbeSection`), `src/lib/market.ts` (`getPortMarket`, `PortPrice { symbol, name, bid, ask }`), `EXECUTE_TRADE { direction, symbol, quantity, price, atomicNumber }`, `getElementBySymbol(symbol)?.baselineValue`, `InputControls` (`PillGroup`, `SearchField`, `Stepper`), `ModalSheet`.

**Steps.**

1. **Row model** (pure, `src/lib/marketView.ts`): `buildMarketRows(market, cargo, discoveredIds, credits, activeContracts)` → `{ symbol, name, rarity, holdQty, bid, ask, vsAveragePct, isNewForCodex, neededForContract }`; `vsAveragePct = ask / baselineValue − 1`. Reused by WI-16 (DRY).
2. **List-first UI:** `SearchField`, filter pills `All · In hold · ★ For Codex · Rare+` (`PillGroup`, `aria-pressed`), `MarketRow` (rarity tile, name, hold qty, price, ▼ green when cheaper than baseline, `★ New` badge).
3. **`TradeSheet`** (`ModalSheet` bottom sheet): Buy/Sell toggle, `Stepper` with `Max`, `You'll have 3,013 CR left`, one plain CTA (`Buy 1 Gold · 412 CR`). Credits stay integers (hard exclusion): validate `quantity × price` is an integer and disable with a reason otherwise. Dispatch the existing `EXECUTE_TRADE`.
4. Remove the select and the probe shop from the market (probes live on the hub, WI-06). Keep one primary **Back to Spaceport**.

**Tests.** `marketView` unit tests (vs-average sign, ★ flag, hold quantity, rare filter); sheet math and disabled states (insufficient credits, nothing to sell); `SpaceportMarketScreen.test.tsx`, `App.phases.test.tsx`; **e2e that select an element via the dropdown must be rewritten** (`browser-controls.spec.ts`, `uat-core-loops.spec.ts`).

**Acceptance.** Search/filter work; ★ New matches `discoveredElementIds`; the sheet never lets the player overspend; rows ≥ 56 px tall; no unlabeled controls.

**Size / PR.** M. **Risks.** `getPortMarket` prices drive the bot's arbitrage — read-only here; do not change them.

---

### WI-11 · Pirate lane intel (state, selectors, first consumer) — **P1 · M · engine + migration** (A7, engine half)

**Goal.** Let the UI show which lanes are pirated **without spoiling the seed**. Today `RouteEdge.hasPirates` is fully known to the engine and invisible to the player; showing it for every lane would remove the risk entirely.

**Design.** Intel is _earned_:

```ts
// GameState
knownPirateEdgeIds: readonly string[];   // lanes that ambushed you, or that a probe flew and found pirated
knownClearEdgeIds: readonly string[];    // lanes you flew from a non-Sol system without an ambush, or a probe found clear
```

A lane in neither list is **unknown**. Sources:

1. `handleTriggerPirateAmbush` (`gameStateMachine.transit.ts`) → add `activeHop`'s edge id to `knownPirateEdgeIds`.
2. A completed hop whose origin is **not** `sol` and where no ambush fired → `knownClearEdgeIds`. (Sol-origin hops are pirate-immune, so completing one proves nothing.)
3. Probe arrival (`probeEngine.ts`, where `probeChartedEdgeIds` is updated) → record the lane's real risk. **Default assumption:** ON (gives probes a second job). Confirm with the owner; if declined, drop source 3 only.

This is **information only**: the ambush rule itself ("first hop through a pirated lane is always ambushed") is unchanged, so the bot's outcomes do not change and the bot may ignore the new fields.

**Pure selectors** (`src/engine/laneIntel.ts`):

```ts
export type LaneRisk = 'pirated' | 'clear' | 'unknown';
export function laneRisk(state: GameState, edgeId: string): LaneRisk;
export interface RouteRisk {
  readonly pirated: number;
  readonly clear: number;
  readonly unknown: number;
  readonly worstCaseToll: Readonly<Record<string, number>>;
} // computePirateToll(cargo)
export function routeRisk(state: GameState, edgeIds: readonly string[]): RouteRisk;
export function lanePriorRate(state: GameState, edgeId: string): number; // PIRATE_EDGE_RATE.safe | .unsafe by endpoint safety
```

`lanePriorRate` is the generator's published prior (12 % safe / 30 % touching an Unsafe system), shown on **unknown** lanes as an approximate chance (`≈ 1 in 8`); never show the seeded truth.

**Persistence.** `withLaneIntelDefaults` (`[]`, `[]`) chained in `toValidPersistedRun`; extend `isValidGameState` (array of strings); initialise at **every** initial-state site; reset on `RESET_NEW_RUN`; kept on `CONTINUE_ENDLESS_MODE`.

**First consumer (so `knip:prod` passes).** In the **existing** `RouteEdge.tsx`/`RouteEdgeLayer.tsx`, draw known-pirated lanes red-dashed (`danger` token) and add an `aria-label` "Pirated lane" — WI-12 builds the full lens on top. Add a Log message in `logDiffMessages.ts` (_"Pirates marked on lane A–B"_).

**Tests.** Reducer: ambush adds once (no duplicates); a safe non-Sol hop adds to clear; a Sol-origin hop adds nothing; cancelled hop adds nothing; a probe flight records the true risk; `laneRisk` never returns `pirated` for an edge in neither list even if `hasPirates` is true (the anti-spoiler test); `routeRisk` worst-case toll equals `computePirateToll(cargo)`; **old save without the fields loads**; 10-seed bot basket unchanged; update any `src/test` invariant helper that enumerates state keys.

**Acceptance.** No UI path reads `RouteEdge.hasPirates` directly (grep `hasPirates` in `src/components` and `src/app` → none); known lanes survive reload.

**Size / PR.** M. **Risks.** The anti-spoiler rule is easy to violate in a view-model; keep the test.

---

### WI-12 · Map-first Star Chart, risk lens, ambush stakes, loss teaching — **P1 · L** (A7, UI half)

**Goal.** Give the most 4X surface the screen it deserves and make risk legible before it hurts.

**Prototype.** `img/after/m07-star-chart.png`, `m08-pirates.png`. **Before:** `img/before/m-chart.png`, `m-chart-mid.png`, `m-pirate.png`, `m-pirate-loss.png`.

**Current code.** `src/components/map/` (`StarMapCanvas`, `StarNodeLayer`, `StarNodeLabel`, `RouteEdgeLayer`, `RouteEdge`, `PirateAmbushPanel`, `MapModeSwitcher`, `ZoomControls`, `RecenterButton`, `StarStatusRings`, `MapGlyph`), `src/components/layout/drawer/NavTab.tsx`, `src/components/drawer/RouteTab.tsx`/`RouteActionDock.tsx`, `src/hooks/useStarMapViewport.ts`, `src/lib/knownMap.ts` (`buildKnownMapView`, `planEditModeTap`), `starmap.ts`, `mapProjection.ts`; constants `MAP_GLYPH_MIN_SCALE 0.9` / `MAX 1.2` clamp glyph scale; `PirateScreen.tsx` (46), `PirateLossScreen.tsx` (73), `computePirateToll`.

**Split into three PRs.**

**WI-12a — Map layout and node language.** The Map tab gives the map **≥ 55 % of the viewport height** (full height when expanded), with no header chrome; zoom, recenter and lens controls sit on the edges at ≥ 44 px and do **not** cover nodes (Appendix A #12). Typed nodes — ship, port, visited, frontier, unknown (`?`), ★ Codex target — with labels ≥ 12 px **after** the glyph scale clamp (raise the base size so `0.9 × base ≥ 12`) and a tag line (`★ S · Ti`, `unscanned`). Lanes carry labels (`1 LY`); known-pirated lanes red-dashed with ☠; unknown lanes show the prior (`≈ 1 in 8`). The ★ tag uses `rankDestinations`/`codexStatus` (WI-04), delivered to the canvas as props by a `src/app` view-model (`buildMapNodeView`).

**WI-12b — Lenses and route peek.** Lens pills (`PillGroup`, `aria-pressed`): **Route · ★ Codex · ☠ Risk · Ports** (extend/replace `MapModeSwitcher.tsx`; read it first). Each lens recolours the **same** map by purpose; ☠ uses `laneRisk`/`routeRisk`. **`RouteSheet`** (new elemental on `ModalSheet`, story first): `Route to Hertz · 2 hops · 3 EN · 3 min · Arrive with 55 EN · ✓ Safe lanes | ☠ 1 pirated lane` from `computeRouteSummary` + `routeRisk`, with a clear **Engage warp** (the existing `ENGAGE_WARP` with the first-leg payload from `useRouteHandlers`). Disabled with a reason when energy is short (use `formatEnergyNeeded`).

**WI-12c — Ambush and loss.** `PirateScreen`/`PirateAmbushPanel`: **stakes up front** — _"Lose 1 × Gold — half of your most valuable stack"_ or _"Empty hold: −5 EN"_ (the view-model calls `computePirateToll(state.cargo)`; the engine applies the same function on `ACKNOWLEDGE_PIRATE_LOSS`, so they agree), a bold evasion meter (`ProgressMeter`, danger tone), and one huge **Evade!** target (`CadenceClickerButton`, ≥ 88 px tall, thumb zone, dispatches `EVASIVE_MANEUVERS` with `comboTier`). `PirateLossScreen`: what was taken, that the lane is now marked ☠ on the chart (WI-11), and one next step (the Next strip's objective); zero rows hidden (WI-01).

**Tests.** Geometry at 390×844: Map tab map ≥ 55 % of viewport height; controls do not intersect any node bounding box (extend `star-map-zoom.spec.ts`); all controls ≥ 44 px; lens buttons expose `aria-pressed`; route sheet math vs `computeRouteSummary` fixtures; ambush stakes string for (a) non-empty hold, (b) empty hold; node view-model never exposes `hasPirates` for unknown lanes; update `chaos.spec.ts`/`uat-core-loops.spec.ts` ambush flows.

**Acceptance.** All of the above; ☠ lens shows **only** earned intel; the ambush screen states the toll before the first tap; the loss screen never shows a zero row.

**Size / PR.** L = 3 PRs. **Risks.** Canvas performance with extra layers (54 systems is small; still profile pan/zoom); text sizes vs map density (keep zoom-dependent label culling).

---

### WI-13 · Codex advisor ("Where next?") — **P2 · M · no new engine** (A9)

**Goal.** Turn the scoreboard into a planning tool.

**Prototype.** `img/after/m11-codex-targets.png`. **Before:** `img/before/m-goals.png`.

**Current code.** `src/components/layout/drawer/ElementCodex.tsx` (the 9 px grid), `AchievementsTab.tsx`, `src/lib/achievements.ts`, `src/lib/elements.ts`.

**Steps.** (1) **Where next?** card at the top of Missions › Codex: top 3 entries from `rankDestinations(state, 3)` (energy, new-element symbols, a risk chip from `routeRisk`) and a **Go** button that plots the route like the Next strip. (2) Hint-aware table driven by `codexStatus` (discovered / hinted nearby / unknown) with a **List** alternative (`PillGroup`), which is also the accessible default for screen readers. (3) The 18-column table is a **minimap**: glanceable at rest; double-tap zooms until cells are ≥ 44 px; tapping a cell opens a detail sheet (name, category, "hinted in Kepler · 5 LY" / unknown). New hook `useCodexViewport` in `src/hooks`.

**Tests.** `codexStatus` fixtures; card order = `rankDestinations`; **Go** dispatches the same actions as the Next strip; keyboard operation of the list view; cell hit areas ≥ 44 px at max zoom.

**Acceptance.** Every undiscovered element is either "hinted nearby" with a destination or "unknown"; no hint appears for an unrevealed system (fog of war).

**Size / PR.** M.

---

### WI-14 · Job board v2 — **P2 · M · no engine** (A10)

**Goal.** Decision-ready contracts.

**Prototype.** `img/after/m12-jobboard.png`. **Before:** `img/before/m-jobboard.png`.

**Current code.** `src/components/contracts/SpaceportJobBoardScreen.tsx`, `src/lib/contractView.ts` (`buildDeliveryItems`, `readyDeliveries`, `DISTANCE_TIER_LABELS`, `DEADLINE_BUCKET_LABELS`, `formatDeadlineLabel`), `src/app/useContractsShell.ts`, `contractEngine.ts`; `MAX_ACTIVE_CONTRACTS = 4`; `ACCEPT_CONTRACT`, `COMPLETE_CONTRACT`.

**Steps.** (1) **Active tray**: accepted contracts with live progress, deadline countdown and a status chip. (2) **Decision cards**: reward, **CR per EN** (`reward ÷ energy of the known path to the destination`, `—` when unreachable), route and deadline, status chip **In hold ✓ / Need 2 · buy here / Ready**, plain-language tags replacing jargon (`Local/Session/Element Supply` → _Short hop · 1 LY_, _Due in 20 min_, _Deliver 2 K_). (3) Sort row `Best CR/EN · Soonest · ★ On the way`. (4) **Accept** states the deposit (`Accept · deposit 40 CR`) and is disabled with a reason at `4/4` slots or insufficient credits. (5) **Feasibility** = known-path seconds ≤ remaining deadline. (6) The bottom CTA is **Back to Spaceport**.

**Tests.** View-model: CR/EN, feasibility, status chips, sort orders; slot-cap and credit gating; `App.contracts.test.tsx`; `tests/e2e/job-board.spec.ts` (label updates: `Leave Job Board`).

**Acceptance.** Every card answers "is it worth it, can I make it, can I afford it" without opening anything.

**Size / PR.** M.

---

### WI-15 · Command Deck v2 + tablet breakpoint — **P1 · L** (B2, B6)

**Goal.** A desktop/tablet experience designed for a pointer and a wide screen, built on the components and selectors from R2–R4.

**Prototype.** `img/after/d1-command-deck.png`. **Before:** `img/before/d-hub.png`, `d1280-hub.png`, `t-hub.png`, `img/overview-desktop-before.png`.

**Current code.** `Screen.tsx`, `DesktopDeck.tsx`, `DockedConsoleTabs.tsx`, `DesktopSettings.tsx`, `SplitDivider.tsx`, `src/hooks/useDesktopPrefs.ts`/`lib/desktopPrefs.ts`, `useMediaQuery.ts`.

**Split into three PRs.**

- **15a — Top bar and console.** Labelled top bar (wordmark, place + safety, credits, energy **meter** with time-to-full, Codex meter, contracts, **Next** pill — all from WI-05 data). Docked console with real tabs `Hold · Missions · Codex · Log · StarBot` and tables via a new **`DataTable`** elemental (semantic `<table>`, `aria-sort`, keyboard-focusable sortable headers, story first).
- **15b — Map pane and context pane.** Map left with lenses, legend, zoom and a **route tray** (`12 LY · 12 EN · 12 min · Safe lanes · Engage warp ⏎`); context pane on the right (system view, selected body with ★ hints, one primary action with its shortcut).
- **15c — Breakpoints.** Lower `DESKTOP_DECK_QUERY` from `(min-width: 1280px)` to `(min-width: 1024px)` with a collapsible console (state in `useDesktopPrefs`); 768–1023 px gets a two-column split (map | active screen) instead of the bottom drawer; < 768 px keeps the 5-tab bar. `Screen.tsx`'s column (`max-w-[430px] lg:max-w-2xl xl:max-w-none`) is revisited so there is no dead side space at 820 and 1180 px (iPad portrait, iPad Air landscape).

**Tests.** `desktop-layout.spec.ts` at 1024×768, 1280×720, 1440×900, 820×1180; `desktop-button-width.spec.ts` (288 px cap) stays; `drawer-height-toggle.spec.ts` for < 768; a geometry test that no region leaves > 8 % of the viewport width empty; `DataTable` sort/ARIA tests.

**Acceptance.** No panel clips at 1280×720; contracts appear once; the map is the visual anchor; every control has a hover/focus state; works with the keyboard alone (see WI-17).

**Size / PR.** L = 3 PRs. **Risks.** Largest layout change; keep mobile untouched (guard with the 390×844 geometry contracts).

---

### WI-16 · Desktop market table and job-board table — **P1 · M** (B3, B4)

**Prototype.** `img/after/d2-market.png`, `d3-jobboard.png`. **Before:** `img/before/d-market.png`, `d-jobboard.png`.

**Steps.** (1) **Market:** `DataTable` with sortable columns Element, Rarity, **Hold**, **Bid**, **Ask**, **vs avg** from `buildMarketRows` (WI-10 — same model, no duplication); search (`/` focuses it), filter pills including **★ For Codex** and **Needed for contract**; a **ticket** panel (qty, total, credits after, **Codex after 48/118**, contracts this stock can serve). (2) **Job board:** table with reward, **CR/EN**, deadline, status; a live **route preview** of the selected contract using the read-only map with the path highlighted, and the feasibility line (`19 m 59 s · 16 m spare`). Both are decisions on the same view-models as the mobile cards (WI-14).

**Tests.** Sorting and filtering through `DataTable`; ticket math; row selection by keyboard; `elemental-ui.spec.ts` for the new primitives.

**Acceptance.** Same data and decisions as mobile, with table density and keyboard operation.

**Size / PR.** M.

---

### WI-17 · Keyboard and pointer — **P2 · S–M** (B5)

**Goal.** Desktop-class input without duplicating game logic.

**Steps.** A `useHotkeys` hook in `src/hooks` mapping `M` map, `S` scan, `⏎` confirm the primary action, `Esc` back/close, `/` search, `↑↓` select rows, `?` shortcut sheet. **Shortcuts dispatch the same engine actions as taps** (engine-first); the primary action is exposed by the view-model as a callback, not discovered from the DOM. Ignore keys while the focus is in an input, textarea or contenteditable (the StarBot chat — `chat-keyboard.spec.ts` guards this). Hover cards on map nodes (hints, distance, risk) only under `@media (hover: hover)`; visible `focus-visible` rings everywhere; `Tooltip` on every icon-only control (`hudTooltips.ts` already holds HUD copy); show `kbd` hints on the primary buttons.

**Tests.** Hook tests (each key → the expected dispatched action; no-op inside inputs); e2e keyboard-only run through scan → mine → route → warp.

**Acceptance.** The whole loop is playable without a mouse; no shortcut is active while typing to StarBot.

**Size / PR.** S–M.

---

### WI-18 · Victory as a trophy + safe replay — **P2 · S–M** (A12)

**Prototype.** `img/after/m10-victory.png`. **Before:** `img/before/m-victory.png`, `d-victory.png`, `d1280-victory.png`.

**Current code.** `src/components/screens/VictoryScreen.tsx` (83 lines; red `Start New Run`), `CONTINUE_ENDLESS_MODE`, `RESET_NEW_RUN`, `GameState.elapsedSeconds`, `MilestoneCounters`, `formatElapsedDurationDHMS` (`offlineProgression.ts`), `src/lib/downloadFile.ts`; registry controls `victory.endless-mode`, `victory.new-run`, `victory.inspect-codex` (`wip`).

**Steps.** (1) The completed periodic table as the hero (rarity-coloured; reuse the read-only `ElementCodex`). (2) Three stats: **game time** from `elapsedSeconds` (no new counter, §4.3 #3), `118 / 118`, and one stat from `MilestoneCounters` (e.g. trades or safe landings). (3) **Keep exploring · Endless** is the primary (`CONTINUE_ENDLESS_MODE`); **New galaxy…** is a ghost action behind the WI-01 `ConfirmAction` (`RESET_NEW_RUN`). (4) **Share Codex**: render the grid to a canvas client-side and share the PNG with the Web Share API (files), falling back to `downloadFile`. **Privacy default:** the image contains only the periodic-table grid, the game time and the date — no seed, no save data, no player identifiers. (5) Remove the obsolete `victory.inspect-codex` `wip` control. Update registry labels.

**Tests.** Screen renders 118 tiles; primary = Endless; New galaxy needs confirm; share falls back when `navigator.share` is absent; `App.phases.test.tsx`, `ActionDocks.test.tsx`, `Screen.stories.tsx`.

**Acceptance.** No red un-confirmed destructive action; no new persisted state.

**Size / PR.** S–M.

---

### WI-19 · New mechanics that fit the rules — **P3 · L each** (A13, revised)

> **Every item here needs product-owner approval before work starts.** None may break §2.3. **Ship upgrades and any "credit sink" that is a hull/engine/shield/weapon/scanner/cargo upgrade are out of scope.**

| Idea                                            | Fit                                                                                                                                                                                     | Engine / platform                                                                                                                                                                                                                                                                                                                                               | Notes                                                                                                                                                                                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Autopilot / action queue**                    | Turns long waits into one decision. StarBot (`useCopilotSession`, `lib/copilot*`) plans routes today, and E1 is moving the headless solver into `playkit/autopilot` as production code. | **Reuse E1's autopilot as the executor; do not write a second planner.** Needs a persisted `plan` in `GameState` (+ migration), an opt-in toggle, and dispatch through the normal reducer actions so outcomes stay seed-reproducible. Mind the bundle budget (`check:bundle`).                                                                                  | Pause on ambush (never auto-evade), stop on low energy, always cancellable. The amended `CLAUDE.md` ("engine + playkit") must allow a UI-driven autopilot; confirm with E1's owner. Playtest the feel first (open question 4). |
| **Push alerts** (arrival, cycle done, deadline) | iOS 16.4+ installed PWAs support Web Push.                                                                                                                                              | **Not engine.** Service worker (`registerServiceWorker.ts`, `pwaManifest.ts`) + a small push backend that stores only `{endpoint, fireAtMs}`.                                                                                                                                                                                                                   | **Do not start without approval** (privacy, hosting). Local timers are unreliable on iOS. Unblocks "Notify on arrival" in WI-09.                                                                                               |
| **Codex sets** (alkali metals, noble gases, …)  | Short-term goals for check-ins.                                                                                                                                                         | `PeriodicElement` (`src/lib/elements.ts`) has only `atomicNumber`, `symbol`, `name`, `rarity`, `extractionDuration`, `baselineValue` — **no category**. Add a small static category table (e.g. `src/lib/elementCategories.ts`, atomic number → category) + derived selectors + new entries in `achievements.ts`; no new state beyond `unlockedAchievementIds`. | Reward must be cosmetic or integer credits — **not** an upgrade.                                                                                                                                                               |
| **Pirate rumours** (credit sink)                | A rule-compliant sink that feeds risk planning.                                                                                                                                         | At a Spaceport, pay N CR to learn the lane risk within 2 hops (writes `knownPirateEdgeIds`/`knownClearEdgeIds`, WI-11); one reducer action.                                                                                                                                                                                                                     | Balance: price against typical credits at that stage; bot can ignore it.                                                                                                                                                       |
| **Extra probe tier**                            | Extends the existing probe system (`probe.types.ts`).                                                                                                                                   | New tier data + balance.                                                                                                                                                                                                                                                                                                                                        | Probes are already a sanctioned mechanic.                                                                                                                                                                                      |

---

### WI-20 · Desktop extras — **P3 · M** (B7)

A persistent **Codex rail** (the periodic table always visible), a log ticker, and multi-hop route editing by dragging on the map (dispatches `PLOT_ROUTE_NODE`/`TAP_ROUTE_NODE`, the same actions as taps). Prototype: none; compose from WI-13 and WI-15.

---

## 7. Cross-cutting specifications

### 7.1 Design tokens (verified in `src/index.css`)

| Group    | Tokens present today                                                                                                                                           | To add (WI-02)                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Core     | `--color-background/foreground/border/input/ring`, `primary` (+`-hover/-active/-foreground`), `secondary`, `destructive`, `muted`, `accent`, `popover`, `card` | —                                                                           |
| Semantic | `--color-success/-bg/-border`, `--color-warning/-bg/-border`, `--color-danger/-bg/-border`                                                                     | —                                                                           |
| Rarity   | `--color-rarity-common/uncommon/rare/epic/legendary`                                                                                                           | —                                                                           |
| Radius   | `--radius-lg/md/sm`                                                                                                                                            | —                                                                           |
| Type     | `--font-sans`, `--font-mono`                                                                                                                                   | `--text-label/body/title/display` (+ line-heights) and the desktop override |

**Type scale.** Mobile **12 / 14 / 17 / 26** px (label / body / title / display); desktop **13 / 14 / 16 / 22**. **Hard floor: 12 px on mobile, 13 px on desktop.** Body copy on iOS inputs must stay ≥ 16 px to avoid Safari's focus zoom (chat input).

### 7.2 New elemental components (each needs a story **before** use)

| Component        | Path                                                                              | Built from                                  | Used by              |
| ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------- | -------------------- |
| `ConfirmAction`  | `src/components/elements/ConfirmAction.tsx`                                       | `ModalSheet`, `ActionButton`                | WI-01, WI-18         |
| `ObjectiveStrip` | `src/components/elements/ObjectiveStrip.tsx`                                      | `ActionButton`, `StatusBadge`               | WI-05, WI-15         |
| `CycleRing`      | `src/components/elements/CycleRing.tsx`                                           | SVG + tokens                                | WI-08                |
| `RevealCard`     | `src/components/elements/RevealCard.tsx`                                          | `ModalSheet`, `StatusBadge`                 | WI-08                |
| `LaneProgress`   | `src/components/elements/LaneProgress.tsx`                                        | `ProgressMeter`                             | WI-09                |
| `RouteSheet`     | `src/components/elements/RouteSheet.tsx`                                          | `ModalSheet`, `StatusBadge`, `ActionButton` | WI-12b               |
| `DataTable`      | `src/components/elements/DataTable.tsx`                                           | semantic `<table>`                          | WI-15, WI-16         |
| `FilterPills`    | thin wrapper over `InputControls.PillGroup` (no new file if `PillGroup` suffices) | `PillGroup`                                 | WI-10, WI-12b, WI-16 |

Feature-folder (non-elemental) compositions: `HubTile` (WI-06), `MarketRow`, `TradeSheet` (WI-10), contract cards (WI-14). Stories live in `src/stories/00-Elemental-UI/` (elementals) or the matching feature group.

### 7.3 Motion and feedback

Ring fills, reveal glow and meter easing use `motion-safe:` utilities and a `prefers-reduced-motion` fallback (static state). **No haptics** on iOS web (`navigator.vibrate` unsupported). Audio is optional and must never be required to understand state.

### 7.4 Accessibility baseline

Landmarks (`<main>`, one `h1`), `aria-label` on every icon-only control (`Tooltip` on desktop), `aria-pressed` on toggle pills, `role="progressbar"` with `aria-valuenow/min/max/text` on meters and rings, focusable scroll regions, 4.5:1 text contrast, 44 px tap targets on mobile / 28 px minimum on desktop, visible `focus-visible` rings. Ignore axe `aria-valid-attr-value` from Radix tab IDs.

### 7.5 iOS PWA notes (not testable in emulation — do a real-device pass)

`viewport-fit=cover`, `apple-mobile-web-app-*` meta and the apple-touch-icon are already in `index.html`; safe-area insets are in use (`var(--sat)`). Prefer `100dvh`/`svh` over `100vh`; avoid hover-only affordances; avoid fixed bottom elements that fight the home indicator (use `env(safe-area-inset-bottom)`); web push needs iOS 16.4+ **and** an installed PWA. Real-device checks to perform after R2 and R3: notch/safe areas, rubber-banding in the drawer, standalone chrome, keyboard behaviour in the StarBot input (`useViewportResetOnKeyboardDismiss` exists).

### 7.6 Copy deck (before → after)

| Where               | Before                                            | After                                                     | WI    |
| ------------------- | ------------------------------------------------- | --------------------------------------------------------- | ----- |
| Route CTA           | `Set Route`                                       | `Engage warp`                                             | 01    |
| Mining CTA          | `Accelerate Extraction`                           | `Tap to accelerate`                                       | 01    |
| Warp CTA            | `Go Faster`                                       | `Tap to go faster`                                        | 09    |
| Warp escape         | `✕ Cancel Hop (Emergency Drop)`                   | `Emergency drop…` (ghost, confirm sheet)                  | 01    |
| Market back         | `Back to Space Port`                              | `Back to Spaceport`                                       | 01    |
| Job board back      | `Leave Job Board`                                 | `Back to Spaceport`                                       | 14    |
| Low energy          | `Insufficient Energy (Need 6.976113333333341 EN)` | `Need 7 more EN`                                          | 01    |
| Victory destructive | `Start New Run`                                   | `New galaxy…` (confirm)                                   | 01/18 |
| HUD titles          | `Pirate Ambush — Traveling to Le…`                | `Pirate Ambush` (+ context line)                          | 01/05 |
| Tabs                | `Nav, Cargo, StarBot, Log, Game, Goals, Debug`    | `Here, Map, Hold, Missions, Comms` (+ `⋯` for Game/Debug) | 05    |
| Help bar            | static sentence per phase                         | **Next** strip (state-aware)                              | 05    |
| Contract chips      | `Local`, `Session`, `Element Supply`              | `Short hop · 1 LY`, `Due in 20 min`, `Deliver 2 K`        | 14    |
| Ambush              | (no stakes)                                       | `Lose 1 × Gold — half of your most valuable stack`        | 12c   |

---

## 8. Testing and regression guide

### 8.1 Where renamed labels are asserted (grep before and after each rename)

| Label                                 | Source files                                                                                                    | Tests / stories / e2e that assert it                                                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Set Route`                           | `RouteActionDock.tsx`, `drawerPanels.tsx`, `featureFlags.ts`                                                    | `BottomDrawer.test.tsx`, `NavTab.test.tsx`; e2e `desktop-layout`, `job-board`, `layout-audit`, `uat-core-loops`, `helpers/layoutAudit.ts`                  |
| `Cancel Hop (Emergency Drop)`         | `StarTravelScreen.tsx`, `helpText.ts`, `featureFlags.ts`                                                        | `App.phases.test.tsx`, `ActionDocks.test.tsx`, `stories/01-Screens/Screen.stories.tsx`; e2e `accessibility-app`, `chaos`, `uat-core-loops`                 |
| `Start New Run`                       | `VictoryScreen.tsx`, `featureFlags.ts`                                                                          | `App.phases.test.tsx`, `ActionDocks.test.tsx`, `Screen.stories.tsx`                                                                                        |
| `Back to Space Port` / `Space Port`   | `SpaceportMarketScreen.tsx`, `hudTitle.ts`, `featureFlags.ts`                                                   | `App.phases.test.tsx`, `SpaceportMarketScreen.test.tsx`, `SpaceportJobBoardScreen.stories.tsx`; e2e `browser-controls`, `uat-core-loops`                   |
| `Accelerate Extraction`               | `MiningScreen.tsx`, `MiningCycle.tsx` (comment), `engine/mining.ts` (comment), `helpText.ts`, `featureFlags.ts` | `App.phases.test.tsx`, `ActionDocks.test.tsx`, `MiningScreen.test.tsx`, `helpText.test.ts`, `Screen.stories.tsx`; e2e `browser-controls`, `uat-core-loops` |
| `Go Faster`                           | `StarTravelScreen.tsx`, `helpText.ts`                                                                           | `App.phases.test.tsx`, `ActionDocks.test.tsx`; e2e `job-board`, `uat-core-loops`                                                                           |
| `Insufficient Energy`                 | `RouteActionDock.tsx`, `SpaceportWelcomeScreen.tsx`, `StarSystemActionDock.tsx`                                 | `App.phases.test.tsx`, `NavTab.test.tsx`, `StarSystemScreen.test.tsx`                                                                                      |
| `Leave Job Board`                     | `SpaceportJobBoardScreen.tsx`, `featureFlags.ts`                                                                | `App.contracts.test.tsx`, `Screen.stories.tsx`; e2e `job-board`                                                                                            |
| `Open actions`                        | `DropdownAndMenu.tsx`                                                                                           | `DropdownAndMenu.test.tsx`, `SpaceportMarketScreen.test.tsx`; e2e `elemental-ui`                                                                           |
| Drawer tab labels (`Nav`, `Cargo`, …) | `tabMeta.ts`, `DrawerTabTrigger.tsx`, `featureFlags.ts`                                                         | `BottomDrawer.test.tsx`, `NavTab.test.tsx`; e2e `helpers/drawer.ts` and every spec that opens a tab                                                        |

### 8.2 Geometry contracts that must never regress (no pixel snapshots)

`tests/e2e/browser-controls.spec.ts` at **390×844**: no horizontal overflow, all controls ≥ 44 px, map ≥ 300×300. `desktop-button-width.spec.ts`: desktop buttons ≤ 288 px. `drawer-height-toggle.spec.ts`, `star-map-zoom.spec.ts`, `chat-keyboard.spec.ts`, `layout-audit.spec.ts`. Add new geometry assertions per WI (HUD row heights in all 13 phases, map ≥ 55 %, console within viewport at 1280×720, ≥ 12 px text).

### 8.3 Save-compatibility and bot-parity procedure

1. **Old-save test:** build a state with the reducer, delete the new field(s), run it through `toValidPersistedRun`/`isValidGameState`, and assert the defaults appear and the game still loads (copy the shape of the existing probe/contract/evasion migration tests in `persistence.test.ts`).
2. **Bot parity:** the 10-seed basket test (`src/engine/endgameSimulation.test.ts` today; E1 may relocate it — find it with `grep -rl runSimulation . --include=*.ts --exclude-dir=node_modules`) must pass on all 10 seeds (SLA 10 s, 15 s under coverage) after any engine **or playkit** change. WI-04 adds a **decision-point parity test** (the UI advisor's top-ranked destination equals the autopilot's chosen hint target at every navigation decision with no contract goal). Proving that the solver move itself changed no decision (decision-trail hash per seed) is E1's job.
3. **Purity:** engine and playkit tests call selectors on `deepFreeze`d state (`src/test/deepFreeze`) so mutation throws.

### 8.4 Audit snippet (mobile legibility and truncation)

Run in Playwright (`page.evaluate`) on each seeded state at 390×844:

```ts
const sizes = new Map<number, number>();
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
for (let n = walker.nextNode(); n; n = walker.nextNode()) {
  const text = n.textContent?.trim();
  const el = n.parentElement;
  if (!text || !el || !el.checkVisibility()) continue;
  const px = Math.round(parseFloat(getComputedStyle(el).fontSize));
  sizes.set(px, (sizes.get(px) ?? 0) + 1);
}
// share below 12px = sum(sizes where px < 12) / sum(all)
// truncation: [...document.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')
```

Baseline (review): 1,309 mobile text nodes, **71.1 %** ≤ 11 px; 2,846 desktop nodes, **64.4 %** ≤ 11 px. The `seedGameRun` helper (`tests/e2e/helpers/seedIndexedDb.ts`) lands each phase; `tests/e2e/helpers/phaseScenarios.ts` already enumerates scenarios.

### 8.5 Diff coverage

`npm run diff-coverage` needs ≥ 85 % of added/modified executable lines covered. Put logic in pure modules (view-models, selectors, formatters) so it is cheap to test; keep components thin. Run `npm run test:coverage` first (it writes `coverage/lcov.info`).

---

## 9. Prototype → work-item map

All boards are in `img/after/`, editable sources in `mockups/<same-name>.html` (+ `mock.css`, `mock.js`; the page's `<meta name="mock-size">` holds width, height and device scale factor).

| Board (`img/after/`)       | Shows                                               | Work item(s)        | "Before" captures (`img/before/`)           |
| -------------------------- | --------------------------------------------------- | ------------------- | ------------------------------------------- |
| `m01-first-launch.png`     | Mission brief + soft install card                   | WI-07               | `m-install-gate`                            |
| `m02-hub-shell.png`        | HUD, Next strip, ★ bodies, 5-tab bar                | WI-05 (+02)         | `m-hub`                                     |
| `m03-spaceport.png`        | Hub tiles, active-contract card                     | WI-06               | `m-port`, `m-port-mid`                      |
| `m04-market.png`           | List-first market + trade sheet                     | WI-10               | `m-market`                                  |
| `m05-mining-discovery.png` | Cycle ring, New badge, reveal card                  | WI-08               | `m-mining`, `m-mining-rare`, `m-orbit-scan` |
| `m06-warp.png`             | Lane progress, while-you-wait, ghost emergency drop | WI-09, WI-01        | `m-warp`                                    |
| `m07-star-chart.png`       | Map-first chart, lenses, route sheet                | WI-12a/b            | `m-chart`, `m-chart-mid`                    |
| `m08-pirates.png`          | Ambush stakes + loss teaching                       | WI-12c              | `m-pirate`, `m-pirate-loss`                 |
| `m09-away.png`             | While-you-were-away report                          | WI-09               | `m-welcome-back`                            |
| `m10-victory.png`          | Trophy, endless, confirm-gated new galaxy           | WI-18               | `m-victory`                                 |
| `m11-codex-targets.png`    | Where-next advisor + codex minimap                  | WI-13               | `m-goals`                                   |
| `m12-jobboard.png`         | Active tray + decision cards                        | WI-14               | `m-jobboard`                                |
| `d1-command-deck.png`      | Command Deck v2                                     | WI-15               | `d-hub`, `d1280-hub`, `t-hub`               |
| `d2-market.png`            | Market table + ticket                               | WI-16               | `d-market`, `t-market`                      |
| `d3-jobboard.png`          | Job-board table + route preview                     | WI-16               | `d-jobboard`                                |
| `f1-foundations.png`       | Type, colour roles, copy, navigation                | WI-01, WI-02, WI-05 | —                                           |

Other "before" captures: `m-cargo`, `m-low-energy` (WI-01), `m-unsafe`, `d-goals`, `d-mining`, `d-pirate`, `d-transit`, `d-victory`, `d1280-victory`. Contact sheets: `img/overview-mobile-before.png`, `img/overview-desktop-before.png`, `img/storybook-elemental-sweep.png`.

---

## 10. Risk register and open questions

### 10.1 Risks

| #   | Risk                                                                                                                       | Impact | Mitigation                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Old saves break on a new state field                                                                                       | High   | Defaults function + old-save test for **every** field (§3.3, §8.3); initialise at every initial-state site                                                                                                  |
| R2  | The solver relocation (E1) lands with a different API or layout than this plan assumes, or changes bot behaviour           | High   | Check E1's public API against WI-04's contract (N1–N6) before coding; build `rankDestinations` from E1's own scoring (never a copy); keep the 10-seed basket green; request missing exports from E1's owner |
| R3  | `knip:prod` rejects exports only tests use                                                                                 | Med    | Land each export with its first app consumer (WI-04 ships with WI-05b; WI-11 ships a minimal map consumer)                                                                                                  |
| R4  | Mass label renames break e2e selectors                                                                                     | Med    | §8.1 matrix; update `helpers/drawer.ts` and `helpers/layoutAudit.ts` first                                                                                                                                  |
| R5  | The reveal overlay (WI-08) blocks e2e clicks                                                                               | Med    | Dismiss helper; never gate rules on the ack                                                                                                                                                                 |
| R6  | Pirate intel spoils the seed                                                                                               | High   | Earned-only lists; anti-spoiler test; no UI reads `hasPirates`                                                                                                                                              |
| R7  | Larger type overflows tight rows                                                                                           | Med    | Restructure/wrap, never shrink; check 360 px                                                                                                                                                                |
| R8  | Elemental/layer rules violated by quick fixes (raw `<button>`, engine import in a component)                               | Med    | Lint + depcruise in CI; route data through `src/app`                                                                                                                                                        |
| R9  | Forbidden mechanic sneaks in (upgrades, cargo caps)                                                                        | High   | §2.3; reject in review                                                                                                                                                                                      |
| R10 | iOS-only behaviour (safe areas, rubber-banding, push) is untestable in emulation                                           | Med    | Real-device pass after R2 and R3; push needs approval and a backend                                                                                                                                         |
| R11 | Prototype numbers are illustrative                                                                                         | Low    | Derive every number from engine/state; do not copy hand-written values                                                                                                                                      |
| R12 | `playkit` now ships in the production bundle (solver code is large)                                                        | Med    | Import only the advisor entry (no barrel); run `npm run check:bundle` (gzipped JS ≤ 350 KB) in the WI-04/05b PR                                                                                             |
| R13 | Two workstreams touch the same configs and docs (`CLAUDE.md`, `eslint.config.js`, `.dependency-cruiser.cjs`, `knip*.json`) | Med    | UX PRs never edit them; rebase on E1 once it merges; if a boundary rule blocks the advisor import, ask E1's owner instead of loosening the rule                                                             |

### 10.2 Open questions — proceed on the **default** and record it in the PR

1. **Audience** — casual idle/clicker players new to 4X? **Default: yes** (brief, Next strip, advisor ship first). If veterans, B2/B5 move up and WI-07 shrinks.
2. **Push backend** acceptable (privacy, hosting)? **Default: no** — WI-19 push stays unstarted; "Notify on arrival" is not rendered.
3. **Debug/Game tabs** — ship to players? **Default: keep, behind `⋯`**, Debug under "Developer".
4. **Autopilot** — opt-in queue changes the feel from active to managerial. **Default: playtest a prototype before building.**
5. **Share image** — desirable? **Default: yes**, grid + game time + date only.
6. **Tablet priority** vs phones? **Default: phones first; tablet in R5.**
7. **Probe-sourced lane intel** (WI-11 source 3). **Default: ON.**
8. **Mission brief for returning players.** **Default: skipped when `existingRun`.**
9. **E1 status and API.** Has `playkit/autopilot` merged, and does it export the scoring/ranking primitives in WI-04's contract (N1–N6)? **Default:** assume it will; if not, request them from E1's owner. Never extract from the test file.
10. **Where does `nextObjective` live?** **Default:** in `playkit/autopilot` (policy, same family as the autopilot); only pure state facts (time-to-full, lane risk) go in `src/engine`. Evaluate "Option B" (derive the objective from the autopilot's next decision) if E1 exposes structured reasons.

---

## 11. Definition of done, commands, stale docs

### 11.1 Per-PR checklist (from `CLAUDE.md`; every command must exit 0)

```bash
npm run lint
npm run typecheck
npm run knip
npm run knip:prod
npm run depcruise
npm run test:coverage
npm run diff-coverage        # needs origin/main; >= 85% of added/changed executable lines
npm run test:e2e             # when UI changed (needs a built app; Playwright against the PWA)
npm run build
npm run format:check         # LAST, after every step that writes files
```

- If you run `node scripts/generate-snapshot.mjs` (the `pr-audit-handoff` skill does), follow with `npx prettier --write docs/CODEBASE_SNAPSHOT.md` and re-run `npm run format:check`; **never commit an un-formatted regenerated snapshot**.
- Invoke the **`pr-audit-handoff`** skill and append its **Code Review Bundle last** in the PR description.
- PR is a **Draft** (`gh pr create --draft`); description order: summary → Pull Request Explanation (pseudocode, Mermaid, risks/gaps) → Code Review Bundle. UI PRs attach 390×844 + 1280×800 screenshots with `gh ... --attach` (never commit them; needs `gh` ≥ 2.99.0).
- **Never merge without explicit approval.**

### 11.2 Useful commands

| Task                       | Command                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Dev server / Storybook     | `npm run dev` · `npm run storybook` (port 6006)                                                        |
| Production preview for e2e | `npm run build` then `npm run preview -- --port 4173` (`http://localhost:4173/space-exploration-pwa/`) |
| One unit test file         | `npx vitest run <path-to-test>` (for the advisor: next to `playkit/autopilot`, per E1's layout)        |
| Bot basket                 | `npx vitest run <path>`: `src/engine/endgameSimulation.test.ts` today (E1 may move it)                 |
| One e2e spec               | `npx playwright test tests/e2e/browser-controls.spec.ts`                                               |
| Storybook e2e              | `npm run test:e2e:storybook`                                                                           |
| Bundle budget              | `npm run check:bundle`                                                                                 |

### 11.3 Stale or misleading docs

- `REPO_CONTEXT.md` is **stale** (describes React 18 / Vite 5 and an old tree). The real stack: React 19.3, Vite 8, Tailwind 4.3, Vitest 5, Storybook 11, Playwright 1.65, TypeScript strict. Trust `package.json`, `CLAUDE.md` and the code.
- `docs/CODEBASE_SNAPSHOT.md` is generated; do not hand-edit.
- `UX_REVIEW.md` keeps its original claims; see §4.3 for what is wrong in it.
- Root `PR_BODY.md` is tracked but unrelated to this plan.
- `CLAUDE.md` still says the bot plays "using only the engine" in checkouts that predate E1. The intended wording is "engine + playkit"; E1 amends it. Do not edit it from a UX PR.

### 11.4 Out of scope (do not build)

Ship upgrades of any kind; alien relics; synthetic/refined alloys; Dark Matter; Overflow Reserve Energy; consumable time-skip chips; cargo capacity limits; `localStorage` saves; `setInterval` game timers; non-integer credits; `solid-js`/`@kobalte/*`/`corvu`; a new visual identity; a mandatory tutorial wall; timers that punish short sessions; hiding the energy economy.
