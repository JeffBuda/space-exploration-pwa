import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** Orders on the surface, at the port and for probes. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const SURFACE_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Surface and mining | land | requires-confirmation | orbiting | land_on_body | APPROACH_LANDING | {"kind":"land"} |  | Proceed? | Starts the probe lander for the body you orbit. | land;descend
Surface and mining | take off | requires-confirmation | landed | take_off | TAKE_OFF | {"kind":"takeoff"} |  | Proceed? | Returns to orbit. | takeoff;take off;lift off
Surface and mining | back to the system | requires-confirmation | orbiting | back_to_system | BACK_TO_SYSTEM | {"kind":"back"} |  | Proceed? | Leaves orbit and returns to the system screen. | back to system;return to system;leave orbit;exit orbit;back
Surface and mining | leave | requires-confirmation | landed | leave_here | TAKE_OFF | {"kind":"leave"} |  | Proceed? | Steps one level back: take off when landed, back to the system hub from orbit, undock at a spaceport. With nowhere to step back to, it says so and offers what fits here. | leave;leave here
Surface and mining | mine an element | execute-without-confirmation | landed | mine_element | SELECT_MINING_ELEMENT | {"kind":"mine","symbol":"Fe"} |  | Mining Iron | Starts mining it at once. With no element, StarBot asks which one. | mine iron;mine Fe;mining iron;start mining iron;extract iron
Port and trading | dock | execute-without-confirmation |  | enter_spaceport | ENTER_SPACEPORT | {"kind":"port"} |  | Docked at Sol | Enters the spaceport of this system. | port;spaceport;dock
Port and trading | market | execute-without-confirmation | port | enter_market | ENTER_MARKET | {"kind":"market"} |  | Market open | Opens the market of the port. | market
Port and trading | undock | execute-without-confirmation | port | undock_spaceport | UNDOCK_TO_ORBIT | {"kind":"undock"} |  | Undocked from Sol | Leaves the spaceport, unless the forgotten power-up password gates the hatch: then breach it or roll the d100 to undock. | undock;leave spaceport;leave port;depart spaceport;exit spaceport
Port and trading | buy | requires-confirmation | market | buy_resource | EXECUTE_TRADE | {"kind":"buy","symbol":"Fe","quantity":3} |  | Proceed? | Buys units at the port price. | buy 3 iron;purchase 3 iron;buy 3 Fe
Port and trading | sell | requires-confirmation | market | sell_resource | EXECUTE_TRADE | {"kind":"sell","symbol":"Fe","quantity":2} |  | Proceed? | Sells units from the hold. | sell 2 iron;sell 2 Fe
Port and trading | buy probes | requires-confirmation | market | buy_probes | BUY_PROBE,BUY_PROBE | {"kind":"buy_probe","tierId":"recon_mk1","quantity":2} |  | Proceed? | Buys Recon Probes of a tier (mk1/recon, mk2, or mk3). | buy 2 recon probes;buy 2 recon probe;buy 2 recon mk1 probes
Probes | launch a probe | requires-confirmation | orbiting | launch_probe | LAUNCH_PROBE | {"kind":"probe","tierId":"recon_mk1","direction":"NE"} |  | Proceed? | Launches a probe along a heading (N, NE, E, SE, S, SW, W, NW). Always confirms, names the probe (the next explorer name, such as Armstrong-1) and highlights any bearing fallback. | probe recon NE;launch probe recon NE;launch recon probe northeast;probe mk1 NE
`);
