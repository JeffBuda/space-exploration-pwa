import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** The map, the route and the flight orders. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const FLIGHT_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Map and route | chart | read-only |  | chart_nearby |  | {"kind":"chart"} |  | Nearby systems from Sol | The charted systems one hyperlane away, nearest first, with distance, energy and time. | chart;list chart;ls chart;nearby;nearby systems;list nearby
Map and route | systems | read-only |  | list_systems |  | {"kind":"systems"} |  | Charted systems | Every system on your chart, by name, with whether you have scanned it. | systems;list systems;ls systems;known systems;all systems
Map and route | route | read-only | routed | list_route |  | {"kind":"route_list"} |  | Current route: | The route you have plotted, leg by leg. \`route <system>\` plots a stop instead. | route;routes;list route;ls route;show route;current route
Map and route | plot a stop | execute-without-confirmation |  | navigate_to | PLOT_ROUTE_NODE | {"kind":"select","systemId":"kepler-186"} |  | Route plotted to Kepler-186 | Adds the system (and any charted lanes to it) to the route. | select Kepler-186;route Kepler-186;plot route Kepler-186;plot Kepler-186;navigate Kepler-186;take me to Kepler-186;go to Kepler-186;head to Kepler-186;add Kepler-186
Map and route | remove a stop | execute-without-confirmation | routed | deselect_route | CLEAR_ROUTE | {"kind":"deselect","systemId":"kepler-186"} |  | Removed Kepler-186 | Removes the system and every later stop from the route. | deselect Kepler-186;unselect Kepler-186;remove Kepler-186
Map and route | undo | execute-without-confirmation | routed | route_undo | CLEAR_ROUTE | {"kind":"undo"} |  | Removed Kepler-186 | Removes the last stop of the route. | undo;deselect;remove last
Map and route | save route | requires-confirmation | routed | route_save | SAVE_ROUTE_SLOT | {"kind":"save_route"} |  | Proceed? | Saves the route to the slot. | save route;store route
Map and route | clear route | requires-confirmation | routed | route_clear | CLEAR_ROUTE | {"kind":"clear_route"} |  | Proceed? | Empties the route. | clear route;reset route
Map and route | system telemetry | read-only |  | inspect_location |  | {"kind":"info","systemId":"kepler-186"} |  | Telemetry for Kepler-186 | A card for the system: bodies, stars, distance from here. Unvisited details say so. | tell me about Kepler-186;info Kepler-186;inspect Kepler-186;telemetry Kepler-186;what's at Kepler-186;how far is Kepler-186;how far away is Kepler-186
Flight | warp | requires-confirmation | routed | engage_warp | ENGAGE_WARP | {"kind":"warp"} |  | Proceed? | Starts the jump along the route. | warp;engage;depart
Flight | abort | requires-confirmation | landing | abort_current_action | ABORT_LANDING | {"kind":"abort"} |  | Proceed? | Aborts the landing run and returns to orbit, losing the probe. | abort
Flight | scan | execute-without-confirmation | unscanned | scan_current_area | SCAN_CURRENT_SYSTEM | {"kind":"scan"} |  | can | Scans the system, or speeds up the scan of the body you are orbiting. | scan;scan the system;scan this system
Flight | orbit a body | execute-without-confirmation |  | orbit_body | SELECT_BODY | {"kind":"orbit","bodyId":"sol-earth"} |  | Orbiting Earth | Flies to orbit a planet or moon of this system. | orbit Earth;fly to orbit Earth
Flight | wait | execute-without-confirmation | drained | advance_time | TICK | {"kind":"wait"} |  | recharged | Lets the running timer finish, or recharges to full when nothing is running. | wait;wait for energy;wait for recharge;recharge;advance time;fast forward;accelerate
Flight | wait a number of seconds | execute-without-confirmation | drained | advance_time | TICK | {"kind":"wait","seconds":90} |  | recharged | Waits that long, never past the end of the running timer. | wait 90 seconds;wait 90s;wait 90
Flight | wait a number of minutes | execute-without-confirmation | drained | advance_time | TICK | {"kind":"wait","seconds":120} |  | recharged | Waits that many minutes, never past the end of the running timer. | wait 2 minutes;wait 2m;wait 2 mins
Flight | start the run | requires-confirmation | install | start_run | COMPLETE_INSTALL | {"kind":"start"} |  | Proceed? | Finishes the install screen and starts the run. | start run;start game;new game;finish install;complete install;start;begin
Flight | accept a pirate toll | requires-confirmation | pirate | continue_after_pirate_loss | ACKNOWLEDGE_PIRATE_LOSS | {"kind":"continue"} |  | Proceed? | Closes the pirate-loss screen. | continue;acknowledge;resume;okay;ok
Flight | take the d100 assist | execute-without-confirmation |  | minigame_assist |  | {"kind":"roll"} |  | No minigame is on screen | Rolls the d100 assist in a minigame instead of playing it. With none on screen it says so. | roll;roll d100;d100;take d100 assist;take d100;assist;minigame assist;auto resolve
`);
