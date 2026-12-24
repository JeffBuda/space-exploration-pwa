import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** The d100 breach of a freighter at the ship's node, and the orders on the bot it hacked. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const HACK_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Hacked bots | hack bot | requires-confirmation | hackBot | breach_freighter | HACK_BOT_BREACH | {"kind":"hack_breach"} |  | Hack Freighter Bot | Breaches the freighter docked at your node for 1000 credits: a d100 roll of 15 or less hacks it. A miss leaves it as it was. | hack bot;breach transponder
Hacked bots | show bot script | read-only | hackedBot | read_bot_script |  | {"kind":"hack_script"} |  | script: | Shows the script of the hacked freighter at your node. | show bot script;list bot script;read bot script
Hacked bots | save bot script to note | requires-confirmation | hackedBot | save_bot_script_note | HACK_BOT_COPY_TO_NOTE | {"kind":"hack_copy_script"} |  | Save Freighter Bot's script | Saves the hacked freighter's script to a new note. | save bot script to note;copy bot script to note
Hacked bots | clear bot script | requires-confirmation | hackedBot | disable_bot_script | HACK_BOT_ARM | {"kind":"hack_disable"} |  | Clear and save Freighter Bot's script | Replaces the script with one that does nothing on each tick, and saves it. | clear bot script;disable bot
Hacked bots | replace settlement account | requires-confirmation | hackedBot | swap_bot_settlement | HACK_BOT_ARM | {"kind":"hack_swap_account"} |  | Pay Freighter Bot's trades to your account | Replaces the freighter's own settlement account in the script with yours. | replace settlement account;use my account for settlement
`);
