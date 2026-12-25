import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** Tester commands: every line opens with `debug`, and they see the whole sector. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const DEBUG_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Debug | debug help | read-only | base | debug_help |  | {"kind":"debug_help"} |  | Debug commands | Lists the debug commands. | debug;debug help
Debug | debug freighters | read-only | hackedBot | debug_list_freighters |  | {"kind":"debug_freighters"} |  | Freighter Bot [hacked]: docked at | Lists every freighter in the sector, hacked or not, with the id of the system it is docked at or flying between. | debug freighters;debug list freighters;debug bots
Debug | debug colonies | read-only | colony | debug_list_colonies |  | {"kind":"debug_colonies"} |  | 1 system with a colony | Lists the systems that have a colony, or are building one, with the body in each. | debug colonies;debug list colonies;debug which systems have colonies
Debug | debug find element | read-only | base | debug_find_element |  | {"kind":"debug_find_element","symbol":"Fe"} |  | Iron (Fe) is minable in | Lists every system, revealed or not, that has the element on a body, with the bodies that hold it. | debug find iron;debug systems with iron;debug where is Fe
Debug | debug move | execute-without-confirmation | base | debug_move_player | DEBUG_MOVE_PLAYER | {"kind":"debug_move","placeId":"kepler-186"} |  | Moved to Kepler-186 (kepler-186) | Puts the ship at any system, or in orbit of any planet or moon, revealed or not, at no cost. It marks the run as having used debug commands. Name a body alone, or with its system ("debug move luna in sol"). | debug move kepler-186;debug move to Kepler-186;debug teleport kepler-186;debug move player to kepler-186
`);
