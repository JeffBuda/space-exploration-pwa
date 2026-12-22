import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** AutoPylot (`autopylot` / `pybot`) commands: status, memory dump, run/script, pause, resume, abort, trial test, reset memory, scripts list, and console log. */
export const AUTOPYLOT_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
AutoPylot | autopylot status | read-only |  | pybot_status |  | {"kind":"pybot_status"} |  | AutoPylot is idle | Mode, script name, runs, commands, memory keys, and fault if any. Changes nothing. | autopylot status;pybot status;is autopylot running?;is pybot running?;autopylot;pybot
AutoPylot | autopylot dump | read-only | pybot_active | pybot_dump |  | {"kind":"pybot_dump"} |  | AutoPylot memory | Formatted summary of AutoPylot persistent memory keys and byte size. Changes nothing. | autopylot dump;pybot dump;autopylot memory;pybot memory
AutoPylot | autopylot run | requires-confirmation |  | pybot_activate | PYBOT_ACTIVATE | {"kind":"pybot_activate"} |  | Activate AutoPylot script | Activates the current/selected AutoPylot script (or Starter Miner when idle). Asks first. | autopylot run;pybot activate
AutoPylot | autopylot script | requires-confirmation |  | pybot_activate | PYBOT_ACTIVATE | {"kind":"pybot_activate","scriptName":"Starter Miner"} |  | Activate AutoPylot script | Checks a named library script and activates it. Asks first. | autopylot script Starter Miner;pybot activate Starter Miner;pybot run Starter Miner
AutoPylot | autopylot pause | execute-without-confirmation | pybot_active | pybot_pause | PYBOT_PAUSE | {"kind":"pybot_pause"} |  | AutoPylot paused | Pauses the running AutoPylot script while keeping manual flight enabled. | autopylot pause;pause autopylot;pybot pause
AutoPylot | autopylot resume | execute-without-confirmation | pybot_paused | pybot_resume | PYBOT_RESUME | {"kind":"pybot_resume"} |  | AutoPylot resumed | Resumes a paused or faulted AutoPylot script. | autopylot resume;resume autopylot;pybot resume
AutoPylot | autopylot abort | execute-without-confirmation | pybot_active | pybot_deactivate | PYBOT_DEACTIVATE | {"kind":"pybot_deactivate"} |  | AutoPylot deactivated | Aborts and deactivates the running AutoPylot script. | autopylot abort;pybot deactivate;autopylot stop;pybot stop
AutoPylot | autopylot test | read-only |  | pybot_test |  | {"kind":"pybot_test"} |  | AutoPylot trial of | Runs a read-only trial on the active script (or Starter Miner) without mutating state. | autopylot test;pybot test;autopylot trial;pybot dry run
AutoPylot | autopylot reset memory | requires-confirmation | pybot_active | pybot_reset_memory | PYBOT_RESET_MEMORY | {"kind":"pybot_reset_memory"} |  | Reset AutoPylot memory | Clears all keys in AutoPylot persistent memory. Asks first. | autopylot reset memory;pybot reset memory;pybot clear memory
AutoPylot | autopylot scripts | read-only |  | pybot_list_scripts |  | {"kind":"pybot_list_scripts"} |  | Starter Miner | Lists scripts currently available in the AutoPylot library. | autopylot scripts;pybot scripts;pybot list scripts
AutoPylot | autopylot log | read-only |  | pybot_log |  | {"kind":"pybot_log"} |  | AutoPylot console | Shows the last 10 lines of the AutoPylot console (or reports that it is empty). | autopylot log;pybot log;autopylot console;pybot console
`);
