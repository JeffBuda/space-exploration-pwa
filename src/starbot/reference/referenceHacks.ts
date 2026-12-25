import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** The d100 breach of a freighter at the ship's node, and the orders on the bot it hacked. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const HACK_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Hacked bots | hack bot | requires-confirmation | hackBot | breach_freighter | HACK_BOT_BREACH | {"kind":"hack_breach"} |  | Hack Freighter Bot | Breaches the freighter docked at your node for 30 credits: opens Password Haxr, and cracking its cipher (or winning the Flip a Quark roll) hacks the bot. A miss leaves it as it was. | hack bot;breach transponder
Hacked bots | show bot script | read-only | hackedBot | read_bot_script |  | {"kind":"hack_script"} |  | script: | Shows the script of the hacked freighter at your node. | show bot script;list bot script;read bot script
Hacked bots | save bot script to note | requires-confirmation | hackedBot | save_bot_script_note | HACK_BOT_COPY_TO_NOTE | {"kind":"hack_copy_script"} |  | Save Freighter Bot's script | Saves the hacked freighter's script to a new note. | save bot script to note;copy bot script to note
Hacked bots | clear bot script | requires-confirmation | hackedBot | disable_bot_script | HACK_BOT_ARM | {"kind":"hack_disable"} |  | Clear and save Freighter Bot's script | Replaces the script with one that waits at its port and does nothing, and saves it. | clear bot script;disable bot
Hacked bots | replace settlement account | requires-confirmation | hackedBot | swap_bot_settlement | HACK_BOT_SET_SETTLEMENT | {"kind":"hack_swap_account"} |  | Settle Freighter Bot's trades to your account | Sets the hacked freighter's settlement to your account: you pay for each load and receive the whole sale. | replace settlement account;use my account for settlement
Hacked bots | skim bot profit | requires-confirmation | hackedBot | skim_bot_settlement | HACK_BOT_SET_SETTLEMENT | {"kind":"hack_skim"} |  | Settle Freighter Bot's trades to a skim | Sets the hacked freighter's settlement to a skim: its own account pays for each load and you receive the profit of each sale. | skim bot profit;use skim settlement
Hacked bots | list hacked bots | read-only | hackedBot | list_hacked_bots |  | {"kind":"hack_list"} |  | You have 1 hacked bot | Lists every bot you have hacked with its status, place, hold, settlement and earnings. | list hacked bots;show hacked bots
Hacked bots | bot status | read-only | hackedBot | read_bot_status |  | {"kind":"hack_status"} |  | Freighter Bot: running | Shows the status of the hacked freighter docked at your node. | bot status;show bot status
Hacked bots | bot fault | read-only | faultedBot | read_bot_fault |  | {"kind":"hack_fault"} |  | Freighter Bot faulted at line 7 | Lists the hacked bots that are faulted, with the line and the cause. | bot fault;show bot faults
Hacked bots | bot earnings | read-only | hackedBot | read_bot_earnings |  | {"kind":"hack_earnings"} |  | Total: 0 CR | Shows what each hacked bot has earned for you. | bot earnings;show bot earnings
Hacked bots | pause bots | requires-confirmation | hackedBot | pause_hacked_bots | HACK_BOT_PAUSE | {"kind":"hack_pause"} |  | Pause 1 hacked bot | Pauses every running hacked bot. A bot finishes a flight under way, then waits. | pause bots;pause hacked bots
Hacked bots | resume bots | requires-confirmation | pausedBot | resume_hacked_bots | HACK_BOT_RESUME | {"kind":"hack_resume"} |  | Resume 1 hacked bot | Resumes every paused hacked bot. | resume bots;resume hacked bots
`);
