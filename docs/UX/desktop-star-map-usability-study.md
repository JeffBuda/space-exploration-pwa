# Desktop Star Map: usability study

**Scope.** The desktop deck (viewport `min-width: 1280px`, the `xl` breakpoint, `DESKTOP_SHEET_QUERY`). The phone layout was out of scope and is unchanged except for one shared fix (F6).

**Method.** A throwaway Playwright pass opened every map phase (`PHASE_SCENARIOS`) at 1910×906 (the reporter's window) and 1280×720 (the smallest desktop), before and after the changes below. It recorded screenshots plus facts for each phase: whether the map was inert, which buttons were highlighted, which controls were reachable, and where the stars sat. The reporter's own save (hub at Drake, 100/100 energy) was loaded locally for the orbit and chart checks. The pass itself was not committed; its assertions live on as `tests/e2e/desktop-star-map-primary.spec.ts`.

**The brief.** The Star Map should be the primary desktop UI. Every game state should be visible with exactly one highlighted call to action. The player must never be blocked from charting a course, and must be able to tell what state the ship is in and which commands that state allows.

## Findings

| #   | Finding                                                                                                                                                                                                                                                                                                            | Severity |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| F1  | **The map had two modes.** Edit / View, with a "View — Route Locked" label in sheet phases. In View a star click only inspected; the route footer was `inert` while a sheet was locked. Players read this as being locked out of planning.                                                                         | Blocker  |
| F2  | **No course controls outside the hub.** Market, Job Board, orbit and mining had no Set course / Clear / Begin Transit, so a charted course could not be acted on from there, although the engine accepts `PLOT_ROUTE_NODE` in every phase.                                                                         | Blocker  |
| F3  | **Nothing said where the ship is or what it could do.** The only hint was the HUD phase name.                                                                                                                                                                                                                      | Major    |
| F4  | **Two highlighted buttons on every screen.** The phase's CTA plus StarBot's "Tap to Speak" (and Send), both `variant="default"`. An idle hub had none: the next step was a thin strip, not a button.                                                                                                               | Major    |
| F5  | **The hub framed the ship too tight.** Arrival zoomed to 3.5×, so neighbouring stars were off-screen. Zooming out stopped at the auto-fit floor (`MAP_FIT_MIN_ZOOM` 0.1), so a "fit" never showed the whole chart. A click on a distant star needed several manual hops to plot.                                   | Major    |
| F6  | **Orbits crowded together** (reported mid-study; affects phone and desktop). The orbit cap measured the gap to the nearest star in raw light years, but stars are drawn 5× further apart (`MAP_RENDER_SPACING_SCALE`). Drake's planets sat at 42 / 87 / 231 / 326 px at 3.5× instead of 133 / 277 / 735 / 1036 px. | Major    |
| F7  | **Leaving required being at the right place.** Begin Transit from a Spaceport screen, orbit or the surface needed a manual undock/leave first.                                                                                                                                                                     | Minor    |
| F8  | **Telemetry needed a click.** Reading a star's hints meant selecting it, which also charted it.                                                                                                                                                                                                                    | Minor    |
| F9  | **The map carried none of the player's state.** A delivery due, a colony, a hacked freighter or a freighter to breach lived only in sheets and tabs; zoomed out, a star looked the same whatever the player had riding on it. Phones had the same gap, plus no sign of the ship's state.                           | Major    |

## Before and after

| Measure (desktop, every map phase)                                | Before                                                           | After                                                                                                             |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Enabled primary-coloured buttons                                  | 2 in every phase with its own CTA; at an idle hub only StarBot's | exactly 1 in every phase, including the idle hub                                                                  |
| Edit / View buttons                                               | present                                                          | none                                                                                                              |
| Map `inert` under a sheet                                         | footer inert while locked                                        | never                                                                                                             |
| Course controls (Set course, Clear, Begin Transit)                | hub only                                                         | every phase                                                                                                       |
| Whole-chart view                                                  | clamped at 0.1×                                                  | **Show whole chart** button, down to `MIN_MAP_ZOOM`                                                               |
| State on the stars (deliveries, colonies, hacked bots, freighter) | none, in sheets and tabs only                                    | badges on the stars, telemetry lines on hover or tap, key in the status card (desktop) or the Help dialog (phone) |
| Drake planet orbit radii at 3.5× (px)                             | 42 / 87 / 231 / 326                                              | 133 / 277 / 735 / 1036 (full orbit size, no overlap, no label collisions)                                         |
| Clicks to chart a star two lanes away                             | one per hop                                                      | 1                                                                                                                 |

## Design: one map, one interaction

```mermaid
flowchart LR
  click[Click a star] --> chart[Chart the course]
  click --> pin[Pin its telemetry]
  hover[Hover a star] --> preview[Preview its telemetry]
  chart --> dock[Course dock: Set course · Clear · Begin Transit]
  dock -->|Begin Transit| leave[Leave dock, orbit or surface]
  leave --> warp[ENGAGE_WARP after the transit confirmation]
  status[Ship status card] -.always visible.-> click
```

1. **The map is never inert on desktop.** No mode switch. A click always charts and pins; hover previews without charting. The engine already allowed this: only `ENGAGE_WARP` is phase-gated (`canEngageWarp`).
2. **Say where the ship is.** On desktop the ship status card (top left) names the state in plain words (_In star system, Docked, In orbit, Landed · mining, Under warp, Ambushed_), what works here, what waits for another place, and what charting does from here. It collapses to one line.
3. **Charting is cheap.** On desktop a click on a distant star charts the shortest known path (extending the current course, or replacing it from the anchor when the path would double back). With no known path the map says what to do (scan a system along the way). Phones keep one-hop-per-tap.
4. **Begin Transit works from anywhere.** `departureActions(state)` is the engine's list of the steps that leave the current place (leave the market, job board or bank; back to system from orbit; take off from the surface). `handleEngageWarp` dispatches them, then `ENGAGE_WARP`. A colony being established, or a pirate ambush, blocks it (`canDepart` is false and the button is absent).
5. **One highlighted button.** The phase's own CTA is the primary. At an idle hub the Next strip's step becomes the primary (a body to scan goes straight to its scan). StarBot's idle buttons use the secondary style on the deck and turn primary only while listening.
6. **The stars carry the state.** A row of badges above a star shows what is riding on it: a delivery due (warning under ten minutes), a mining colony (dashed while it builds), a hacked bot (filled when it has stopped on a fault) and an unhacked freighter drifting at the ship's own star, with its breach cost and odds. Shape names the kind and the ring style the urgency, so nothing relies on colour alone. A badge never names a star the map does not show, and a freighter is only visible where the ship is. The same facts are in the star's accessible description (its name is unchanged, so existing lookups by name keep working), the telemetry card (hover or tap) and a key inside the status card.
7. **Phones get the same state.** The badges and the telemetry lines are on the phone map too. A tap selects: it opens the selection sheet at its peek, whose one button charts one hop, adds a stop, scans or goes there, and its handle expands the telemetry lines. The phone has no status card and no Edit / View switch; the badge key lives in the Help dialog.
8. **Room to see the chart.** **Show whole chart** zooms to every known star. Orbits use the drawn star spacing, so the player sees the vastness of the system rather than a cluster.

## What shipped

- Course controls, auto-routing, hover preview and Show whole chart are desktop only, gated by `useMediaQuery(DESKTOP_SHEET_QUERY)` / `xl:` classes. Phones share the orbit-spacing fix (`neighbourOrbitCap` in `src/lib/mapZoomTier.ts`) and the badges and telemetry lines (in the selection sheet).
- Engine: `departureActions`, `canDepart` (`src/engine/actionRules.ts`).
- Lib: `planEditModeTap(..., { autoRoute })` (`src/lib/knownMap.ts`), `describeShipStatus` (`src/lib/shipStatus.ts`).
- Lib: `buildMapBadges` (`src/lib/mapBadges.ts`): deliveries due, colonies (built or building), hacked bots (docked, or flying in to their destination) and a freighter at the ship's star.
- UI: `ShipStatusCard`, `DesktopMapOverlays`, `SelectionSheet`, `useMapSelection`, the Fit control, the dock suggestion (`suggestedAction`), `StarNodeBadges`, `MapBadgeKey`, `MapBadgeLines`.
- Tests: unit tests for each of the above; `tests/e2e/desktop-star-map-primary.spec.ts` covers all eight map phases, departure from four places, hover versus click, two-hop auto-route, whole-chart fit, idle and charted primary, and ending the run on the CODEX COMPLETE screen. It also covers the badges: chips and accessible descriptions on the stars, the key, and the telemetry lines on hover. `tests/e2e/mobile-map-badges.spec.ts` covers the same state on a phone.

## Ideas deferred (not built)

- **More badges.** A badge for a probe's landing, a body's pending Codex hint and a pirated lane's toll would complete the picture; a hacked bot in flight could also ride its lane as a moving marker instead of a chip at its destination.
- **Objective ghost route.** Draw the Next step's path faintly on the map, and promote it to the course with one click.
- **Keyboard:** `Esc` unpins, `F` fits the chart, arrow keys step between neighbours, `Enter` charts.
- **Resizable or collapsible sheet.** The docked sheet is a fixed 28 rem; a drag handle would give the map more room on a 1280 px window.
- **Hub arrival framing.** The hub still frames at the deep tier on arrival. A "system tier first, deepen on demand" rule would make large systems calmer on small windows.
- **Per-port scaling.** The universe is intended to reach hundreds of ports; Show whole chart and the fit floor will need clustering and level-of-detail at that size.

## Known gaps

- The idle-hub suggestion covers the Next strip steps that have an action (scan a body, or the strip's own tap). Steps that only inform (waiting for energy, arriving) show no suggestion.
- The win is verified from a seeded last-element mine (`CODEX COMPLETE`). A full manual playthrough through the map was not run; the headless endgame bot still plays the whole game on the engine alone.
- On phones, a system's orbits are drawn at full size, so its outer planets sit far off screen. `viewportOrbitCap` (`src/lib/mapExpansionPlan.ts`) keeps the innermost planet on the map and `moonUnitFor` keeps each moon at least 48 px from its planet, so planets and moons are visible and tappable at every zoom from the deep tier up; the outer planets still take a pan.
- A hacked bot that is flying shows at the port it is flying to ("flying in"), not on the lane, and only when that port is on the map. A port the player has not charted shows no badge at all.
- Badges draw above a star, so two stars close together at a low zoom can overlap their chips. The status card, telemetry lines and key carry the same facts.
- Phones: the collapsed status card covers a small corner of the map, and the expanded card covers the ship's star until it is collapsed again. The phone toolbar has no Show whole chart control (the row is full at 390px).
