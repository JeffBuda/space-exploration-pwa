# StarBot multi-hop routing — fix plan (prompts in priority order)

Audit date: 2026-12-16. Branch context: `t3/review-chatbot-multihop-routing`.

**Question.** Can a chat-only player list nearby systems, plot a multi-hop route
through known systems, expand the frontier by scanning adjacent unknowns, and
cancel or edit the course — and does the star map behave the same way?

**Method.** Checked the generated command reference (`COMMANDS.md`, which a test
keeps honest), the live chat stack (`src/lib/copilot*`, wired in `src/App.tsx`
via `useCopilotSession`), the engine (`routeEngine`, `starMapDiscovery`,
`gameStateMachine.orbits`/`transitions`), and the map UI (`NavTab`, `RouteTab`,
`RouteActionDock`, `StarMapCanvas`).

## Baseline: what already works (do not re-audit)

- `chart` / `nearby` lists systems one charted lane from the current system,
  nearest first, with LY · EN · time (`copilotChartPlanner.ts`).
- `systems` lists every revealed system with scanned/unscanned marks.
- `route <system>` (aliases: `plot`, `navigate`, `take me to`, `go to`,
  `head to`, `add`, `select`) runs Dijkstra over charted lanes from the route
  tail and auto-inserts intermediate stops — test-proven:
  `shipCopilotParser.test.ts` "plots a multi-hop path over the known
  hyperlanes" (Sol → Kepler-186 → Tesla, 2 hops, 7 EN).
- `scan` scans the current system (5 EN) and reveals its 1–5 adjacent systems.
- `scan frontier [system]` never scans: a system is only scanned from inside
  it (the engine refuses `CHART_FRONTIER_EDGE` for any other system). It names
  the revealed, unscanned, unvisited systems and says how to fly to one.
- `clear route` / `reset route` (asks "Proceed?"), `undo` and `remove <stop>`
  (instant; removal truncates every later stop), `save route` / `load route`
  (ask "Proceed?"), `info <system>` (hops/EN/LY card + View on Map button).
- Fog rule: a lane is charted only when both ends are revealed and at least one
  end is scanned (or probe-charted). Unrevealed systems can never be named,
  listed, or scanned — that part is by design.

## Priority order

| #     | Fix                                                        | Why this rank                                                                    |
| ----- | ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| P0-1  | Map taps bridge multi-hop like chat does                   | Same intent, opposite behaviour per input method — the core inconsistency        |
| P0-2  | Mid-transit chat reads anchor at the in-flight destination | `route`/`chart`/`info` currently describe the system you left                    |
| P0-3  | Map Begin Transit uses the first-leg affordability rule    | A route flyable in chat is greyed out on the map                                 |
| P1-4  | `frontier` list command                                    | Frontier scan exists but its candidates are undiscoverable on demand             |
| P1-5  | `cancel route` / `cancel course` phrases                   | The first words every user tries do nothing                                      |
| P1-6  | ~~Frontier-scan button on the map Info card~~ withdrawn    | A system is scanned only from inside it, so a remote-scan button is not allowed  |
| P2-7  | Itinerary grammar: `route via X to Y`, `route X, Y`        | Custom multi-stop courses need one line per stop today                           |
| P2-8  | Disambiguate `scan` and document phase gating in help      | `scan` means body-scan in orbit; warp/scan phase limits surprise                 |
| P2-9  | ~~"View on Map" focuses the named system~~ dropped         | The button was removed: the chat lists the map in words (`nav`, `next`, `lanes`) |
| P3-10 | Playkit/copilot multi-hop drift guard                      | The advisor-side intent stack is silently single-hop                             |

Each prompt below is self-contained: paste it into a fresh session on its own
branch. Every prompt assumes the repo `CLAUDE.md` workflow (iterate with
`npx tsc --noEmit` + touched tests only; `npm run check:fast` before push;
`npm run verify` once when ready; Draft PR + `pr-audit-handoff`).

---

## P0-1 — Bridge multi-hop on map taps (chat/map parity)

```
Fix the chat/map inconsistency in multi-hop route plotting.

Context: In chat, "route Tesla" runs Dijkstra over charted lanes and
auto-plots intermediate stops (src/lib/copilotRoutePlanner.ts planSelect,
using findShortestPath from src/engine/routeEngine.ts). On the star map,
tapping a non-adjacent known system in Plan mode is rejected with "No
direct charted hyperlane from <tail> to <name>" (selectNodeInEditMode in
routeEngine.ts; planEditModeTap in src/lib/knownMap.ts dispatches a single
TAP_ROUTE_NODE). The engine action PLOT_ROUTE_NODE is adjacent-only by
design (gameStateMachine.orbits.ts handlePlotRouteNode) — do not change
engine semantics; compose multiple PLOT_ROUTE_NODE actions client-side,
exactly as the chat planner does.

Change planEditModeTap (src/lib/knownMap.ts) so that tapping a known system
that is not yet on the route:
- computes findShortestPath over the known edges from the current route
  tail (routeAnchorId(state) when the route is empty),
- returns one PLOT_ROUTE_NODE action per intermediate stop, in order,
  when a path exists,
- keeps the existing error hint when no charted path exists.
Preserve current tap semantics for: tapping the route anchor (clears),
tapping the tail (pops), tapping an earlier stop (truncates downstream),
tapping the in-flight destination (locked error). All of those stay
single TAP_ROUTE_NODE.

Tests: extend src/lib/knownMap.test.ts — distant tap returns the full
PLOT_ROUTE_NODE sequence; unreachable tap returns no actions + the error
string; existing tap cases unchanged. Add or extend a component test only
if the tap dispatch path changes shape.

Acceptance: tapping Tesla on the map from Sol (Kepler-186 charted between)
plots Sol→Kepler-186→Tesla identically to typing "route Tesla". Report any
place the old error copy is asserted in tests and update it deliberately.
```

## P0-2 — Anchor mid-transit chat reads at the destination

```
Fix mid-transit route/chart/info reads in StarBot to anchor at the
in-flight destination instead of the origin system.

Context: On ENGAGE_WARP the first stop moves out of activeRoute into
activeHop (src/engine/gameStateMachine.transitions.ts handleEngageWarp),
so [origin, ...activeRoute] no longer describes the remaining course; the
remaining course is anchored at routeAnchorId(state) = activeHop.toNodeId
(src/engine/routeEngine.ts). The chat planner already uses the anchor for
the route tail in planSelect, but routeSummaryOf, planInfo and planChart
anchor at state.currentLocationId (src/lib/copilotRoutePlanner.ts,
src/lib/copilotChartPlanner.ts nearbySystems). The map (NavTab) already
uses the anchor — chat is the odd one out.

Changes:
- routeSummaryOf and planInfo ("From here") anchor at routeAnchorId(state).
  describeRoute copy should make the anchor obvious while underway, e.g.
  name the destination of the leg in flight as the starting point.
- planChart ("Nearby systems from X") lists neighbours of the anchor when
  a hop is in flight, and says so ("from <destination>, where you are
  headed"). Note lanes out of an unscanned destination may be hidden by
  the fog rule — the existing empty-state copy ("Scan the system…")
  must not tell the player to scan a system they have not arrived at;
  adapt the hint for the in-flight case.
- Audit other currentLocationId uses in copilotRoutePlanner.ts and
  copilotChartPlanner.ts for the same bug; leave non-route reads (status,
  cargo, where) alone.

Tests: shipCopilotParser.test.ts already has an IN_TRANSIT fixture
("keeps planning stops while underway"); add cases asserting route list,
info distance and chart neighbours are computed from the destination
while a hop is in flight, and unchanged when parked.

Acceptance: mid-hop, "route", "info <next-stop>" and "chart" all describe
the course from the destination system, matching the map's itinerary.
```

## P0-3 — First-leg affordability for map Begin Transit

```
Make the map's Begin Transit button use the same affordability rule as
chat warp: only the first leg must be affordable now.

Context: Chat warp deliberately checks only the first leg
(src/lib/copilotFlightPlanner.ts planWarp — energy regenerates between
hops, so a route whose total exceeds the tank is still flyable). The map
dock disables Begin Transit unless the whole route is affordable:
canFly = legs.length > 0 && summary.canAfford (src/components/drawer/
RouteActionDock.tsx CourseActionRow), and its hint quotes the total
shortfall. Same route: flyable in chat, greyed out on the map.

Changes:
- Introduce one shared helper (put it next to computeRouteSummary's
  consumers, e.g. in src/lib/ alongside routeSheetView, or on RouteSummary
  if the engine shape allows) answering "first leg affordable now" and
  the next-hop shortfall.
- RouteActionDock: enable Begin Transit on the helper; the insufficient-
  energy hint quotes the NEXT hop ("Next hop needs X EN · you have Y"),
  not the route total. Keep Set course / Clear enablement unchanged.
- Audit every other Begin Transit enabler for the same total-cost rule:
  RoutePeek/RouteSheet (src/components/elements/RouteSheet.tsx via
  routeSheetView) and the App-level warpAvailable wiring. Unify all of
  them on the helper; chat warp copy stays as is.

Tests: RouteActionDock.test.tsx — route total > currentEnergy but first
leg affordable ⇒ Begin Transit enabled and hint absent/next-hop wording;
first leg unaffordable ⇒ disabled with next-hop shortfall text.
Update existing assertions that quote total-shortfall copy.

Acceptance: no surface disables warp for a route whose first leg is
affordable; no surface enables it when the first leg is not.
```

## P1-4 — Add a `frontier` list command

```
Add a read-only StarBot command that lists the unscanned frontier systems
that "scan frontier" names, on demand.

Context: frontierCandidateIds (src/lib/copilotPlanSupport.ts) already
computes revealed + unscanned + unvisited systems, but nothing lists them
unless a bare "scan frontier" happens to bounce with several candidates
(src/lib/copilotFlightPlanner.ts planScanFrontier), or the help
quick-prompt picks the first. Players cannot answer "what can I still
chart from here?".

Follow the new-starbot-command skill (.claude/skills/new-starbot-command/
SKILL.md) end to end. Proposed surface:
- Phrases: "frontier", "list frontier", "ls frontier" (and natural kin
  the skill's process surfaces, e.g. "what frontier systems are left").
- Reply: every candidate by name, nearest-first by charted hops/LY when a
  path exists, falling back to "no charted lane yet" (fog rule: lanes out
  of unscanned systems are hidden — reuse the info planner's distance
  computation rather than inventing one). Mark which one a bare
  "scan frontier" would pick, if any. Empty state must suggest the next
  useful step ("scan" here if unscanned, else "chart"). viewOnMap: true.
- Add it to the navigation help category examples so "help navigation"
  teaches it, and regenerate docs/starbot/COMMANDS.md via the command
  reference test (UPDATE_STARBOT_COMMANDS=1), never by hand.

No engine action: this is a pure read over existing observation helpers.
Do not bypass frontierCandidateIds with a second definition of frontier.

Tests: parser kind + planner output for zero/one/many candidates,
including the fog-hidden-lane wording; command-reference regeneration.
```

## P1-5 — Teach StarBot `cancel route`

```
Teach StarBot the phrases "cancel route" and "cancel course" as aliases
for clearing the plotted route.

Context: Clear-route today is only "clear route" / "reset route"
(copilotIntentCatalog.ts clear_route entry; docs/starbot/COMMANDS.md).
Bare "cancel" is the "No" answer to a pending "Proceed?" — it must NOT
be repurposed. The two-word forms are unambiguous and are what users
will type first; today they fall through to clarification or nothing.

Follow the new-starbot-command skill. Requirements:
- "cancel route", "cancel course", "abort route" (confirm or reject the
  third against the skill's alias rules) map to the existing clear_route
  command — same planner, same "Proceed?" confirmation, same mid-transit
  behaviour (remaining stops dropped, leg in flight completes).
- Bare "cancel" keeps meaning "decline the pending proposal" exactly
  once — add a regression test pinning that "cancel route" never
  resolves as the pending-proposal answer when no proposal is pending,
  and that a pending warp proposal is still declined by bare "cancel".
- Regenerate docs/starbot/COMMANDS.md via the command-reference test.

Tests: copilotUtilityCommands/shipCopilotParser phrase cases for each
new alias in routed and empty-route states; session test for the
bare-cancel regression above.
```

## P1-6 — Frontier-scan button on the map selection sheet (withdrawn)

**Withdrawn. Do not build this.** The game rule is that a system is scanned only
from inside it, and a body only from the system it is in. The engine refuses
`CHART_FRONTIER_EDGE` for any system but the current one, and `scan frontier`
in chat only explains how to fly there. The prompt below is kept as history.

```
Add a "Scan frontier" action to the star map's system selection sheet so
CHART_FRONTIER_EDGE is reachable from the map, not only from chat.

Context: The map offers Scan System only for the current system
(RouteActionDock needsScan). Tapping an unscanned revealed system opens
its selection sheet (buildSelectionSheet in src/app/selectionSheet.ts),
whose one button charts a course; no component dispatches
CHART_FRONTIER_EDGE today. The sheet has a single commit button, so the
plan must say which action a scan candidate gets.
Chat has had "scan frontier <system>" all along — map users must know
to switch to chat.

Changes (elemental UI only — ActionButton from src/components/elements):
- In buildSelectionSheet, when the selected node is a scan candidate
  (revealed, unscanned, unvisited, not the current system), show
  "Scan frontier (5 EN)"; dispatch CHART_FRONTIER_EDGE with that node id.
  Thread a new optional callback through HubView from the app shell,
  mirroring onScanSystem's existing wiring. Cost from
  GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST, never a literal.
- Disable with a reason when energy is short, and hide/disable outside
  the phases where the engine accepts the scan (hub/spaceport welcome,
  matching the chat planner's SYSTEM_SCAN_PHASES). A scanned or current
  system shows no button (the current system already has Scan System).
- After a successful scan the card should not offer it again (state
  refresh handles this; assert it in tests).

Tests: selectionSheet test for button presence/absence/disablement;
a shell-level test that the callback dispatches CHART_FRONTIER_EDGE.
Add/update a Storybook story showing the sheet with the button.
This PR changes UI: run the CLAUDE.md UI checks (e2e, storybook build,
screenshots) once at PR creation.
```

## P2-7 — Itinerary grammar: `via` and comma lists

```
Extend StarBot route plotting with multi-stop itineraries in one line:
"route via <A> to <B>" and "route <A>, <B>".

Context: Today one destination per line; each "route X" Dijkstra-bridges
from the current tail (copilotRoutePlanner.ts planSelect). A line with
two orders runs neither (COMMANDS.md "two reads in one line" — reads
only). Forcing one line per stop makes custom tours tedious and is the
main missing piece for "plot a route through these systems".

Design first, in the PR description (no new engine action):
- "route via Kepler-186 to Tesla" = extend to Kepler-186 (Dijkstra),
  then extend to Tesla (Dijkstra from the new tail). "via" forces the
  named stop even when the shortest path would skip it.
- "route Kepler-186, Tesla" = the same sequence left-to-right.
- A destination already on the route, the current system, or an
  unreachable leg aborts the WHOLE itinerary with the existing refusal
  copy naming the failing leg — never a partial plot. (The planner
  previews by folding the real reducer, so atomicity is checkable
  before dispatch.)
- Do not change the two-orders-per-line rule for mixed read+order or
  order+order lines; this grammar is route-only.

Follow the new-starbot-command skill for catalog phrases; regenerate
COMMANDS.md. Check the compound-line machinery (copilotCompound.ts) so
the new grammar is not double-parsed as two commands.

Tests: parser cases for both grammars; planner cases — via-stop honoured
even when off the shortest path, multi-stop happy path, atomic refusal
when leg 2 is unreachable (route unchanged), already-on-route refusal.
```

## P2-8 — `scan` disambiguation + phase-gating help

```
Make the two meanings of "scan" and the phase limits on warp/scan
discoverable in StarBot's own words, without changing engine phases.

Context: "scan" on the hub runs SCAN_CURRENT_SYSTEM; in orbit it starts
the body-scan minigame; in market/job-board/transit it is refused.
Likewise route editing is allowed in most phases (phaseTraits
routeLocked table) while warp/scan/scan-frontier only run from
STAR_SYSTEM_HUB and SPACEPORT_WELCOME. Players learn all of this from
refusals.

Scope (copy and routing of suggestions only — no phase-rule changes):
- In orbit, when the current system is unscanned, "scan" (body scan)
  still wins, but the begun-scan reply adds one line naming the
  system-scan path: e.g. 'Say "back" then "scan system" to chart this
  system's lanes.' Mirror a hint in the body-already-scanned refusal.
- "scan system" / "scan this system" must never start the body-scan
  minigame in any phase (pin with tests in hub and orbit fixtures).
- help navigation gains a short phase note: plotting works on most
  screens; warp and both scans run from a star system or spaceport
  lobby. Keep the overview ≤8 lines per copilotHelp conventions —
  put the table in the navigation category text, not the overview.
- The wrong-screen refusals for warp/scan/scan-frontier already name
  the screen; extend them with the concrete next phrase where one
  exists ("back" from orbit, "undock"/"leave market" from spaceport
  sub-screens) using the existing exits machinery rather than new copy
  tables.

Tests: orbit "scan" hint appears iff current system unscanned;
"scan system" never yields START_OR_ADVANCE_SCAN; help navigation text
contains the phase note; existing refusal tests updated deliberately.
```

## P2-9 — "View on Map" focuses the named system (dropped)

> The chat is the interface, so the button was deleted instead. Charting happens in text: see
> `nav`, `next`, `lanes`, `lanes of <system>`, `planets in <system>` and `new course` in
> `docs/starbot/COMMANDS.md`.

```
Make the chat "View on Map" button navigate to the system the reply was
about, not just open the Nav panel.

Context: Replies set viewOnMap (chart/systems/route/info/scan results),
but App's onViewOnMap is openPanel('nav') (src/App.tsx openStarChart) —
the map opens wherever the viewport happened to be, with no inspected
node. For a 50-system chart the button is close to useless.

Changes:
- Thread an optional target node id from the reply through
  CopilotMessage → ChatTab onViewOnMap(nodeId?) → App state. Route/info
  replies target their destination; scan replies target the scanned
  system; chart/systems target the current system.
- NavTab accepts an external "focus request" (node id + a nonce/counter
  so repeated taps re-focus): sets the inspected node (Info-mode card
  semantics — decide in the PR whether it also switches mode to info,
  and justify it) and recentres the viewport on that node. Extend
  useStarMapViewport with a recenter-on-node path next to
  recenterOnShip; reuse its projection/clamping so insets still apply.
  Messages without a target keep today's behaviour.

Tests: ChatBubble/ChatTab — button passes the target id; App-level or
NavTab test — focus request sets inspected node and recentres; existing
viewOnMap tests updated for the new signature.
UI-changing PR: CLAUDE.md UI checks + screenshots once.
```

## P3-10 — Guard the playkit/copilot multi-hop drift

```
Pin the relationship between the playkit intent ledger's single-hop
PLOT_ROUTE_NODE and the live copilot planner's multi-hop plotting, so
the advisor stack cannot silently diverge again.

Context: src/playkit/intentsFlight.ts PLOT_ROUTE_NODE.plans exactly one
engine action and is legal only for a revealed node — but the engine
rejects non-adjacent plots at dispatch, so a playkit plan naming a
distant system is a no-op in practice. The live chat planner
(copilotRoutePlanner.ts) Dijkstra-bridges instead. Nothing states or
tests that these are intentionally different layers (ledger primitives
vs. planner composition), and the FLIGHT_INTENTS examples ("select
<system>") read as if distant selection works.

Changes (test + copy only, no behaviour change):
- Add a parity test (playkit parity.test.ts territory) asserting: for a
  fixture state where the destination is two hops away, the copilot
  planner emits the intermediate PLOT_ROUTE_NODE sequence, and the
  playkit intent either emits only the adjacent hop or is explicitly
  documented as single-hop primitive. Encode whichever invariant the
  PR description argues for — but make it a test, not a comment.
- Fix the playkit example/speech copy so it does not promise distant
  plotting (speechTemplate "Plot a route to …" overclaims today).
- Cross-reference comment at both definitions pointing at each other
  and at this plan's P0-1 (map taps now bridge the same way).

Acceptance: removing the Dijkstra bridging from either side fails a
test that names the intended contract.
```

---

## Explicitly deferred (do not fold into the prompts above)

- **Remove-and-rebridge:** deleting a mid-route stop while keeping later
  stops (`removeRouteStopAtIndex` truncates by design). Needs its own
  design: rebridge via Dijkstra or refuse with copy.
- **Replace-fresh plotting:** `route <X>` always extends from the tail.
  A future "plot route to X from here" that clears first is a P2-7
  follow-up once `via` exists to compare against.
- **Bulk frontier scan** (`scan all frontier`): each scan costs 5 EN and
  reveals new candidates; needs a bounded, confirm-first design, not a
  loop-until-empty command.
- **Tour/`visit all charted` plotting:** an optimisation problem over a
  fog-gated graph; only worth it once P2-7's sequential grammar exists.
