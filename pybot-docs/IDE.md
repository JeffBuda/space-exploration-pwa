# PyBot IDE & In-Game Controls

You can author and test PyBot scripts in two places:

1. **[PyBot IDE](../../pybot-ide/)** — a dedicated desktop web workbench with a CodeMirror 6 editor, live static checker, seeded simulator, dual fog/engine state viewer, and persistent script library.
2. **In-Game AutoPylot (`Comms → PyBot` & StarBot)** — run, pause, resume, test, and inspect scripts directly inside your live game session.

## 1. PyBot IDE Overview

PyBot IDE is deployed alongside the game at `pybot-ide/` in its own Vite bundle (`vite.pybot-ide.config.ts`) so desktop tooling adds zero bytes to the mobile PWA.

```text
+----------------------------------------------------------------------------------+
| PyBotIDE                                                          [Check passes] |
| [Seed][New game][Load game save…][Reset game] (origin)  Whitespace Reference | …  |
+--------------------------------+--------------------+----------------------------+
| [Script 1 x][Script 2 x][+]    | What the script    | Engine truth               |
| Script editor [Save Check      | sees               |                            |
|   Trial run Step] (?)          | (?)                | (?)                        |
+--------------------------------+--------------------+----------------------------+
| Check (?) | Console (?)      | Memory (?)  | Game log (?)   [Reference (?)]      |
+-----------+------------------+-------------+-------------------------------------+
```

The workbench fills the browser window and never scrolls as a page; each pane scrolls inside itself. It is built for a desktop browser, not a phone. Drag the bar between any two panes to resize them, use the arrow keys on a focused bar (Shift for bigger steps), or double-click a bar to put the panes back to their starting sizes. Every pane has a **?** button that explains what the pane is, how to use it, and why it helps.

### Editor & Script Library

- **Tabs:** Each open script is a tab with a close **×** (with the keyboard, press **Delete** on the tab). A dot on a tab means unsaved changes. Closing a tab with unsaved changes asks **Save**, **Don’t save** or **Cancel**. Closed scripts stay in the library and come back from the **Open script…** list; **+** starts a new script from the default AutoPylot script.
- **Save:** Edits live in the open tab until you press **Save** or Ctrl/Cmd+S. Rename, Import and the library list save at once.
- **CodeMirror 6 Editor:** Dark theme that follows the app's colors, Python syntax highlighting, line numbers, bracket matching, 4-space `Tab` / `Shift-Tab` indentation, automatic conversion of pasted tabs to spaces, and a **Whitespace** toggle.
- **Live Static Check:** Runs `checkSource()` as you edit, displaying inline diagnostics and populating the **Check** pane with exact `(line, col)` locations and links to [Language & Keywords](LANGUAGE.md) or the [language ladder](LANGUAGE.md#10-the-ladder-after-v1).
- **IndexedDB Script Library:** Named scripts persist across browser restarts in a dedicated `pybot-ide` IndexedDB database with `languageVersion` validation.
- **Import & Export:** Download any script as a `.py` file with **Export**, or load `.py` files and pasted text with **Import**.

### Test Game Controls & State Inspection

The **test game** is a private copy of the game engine that your scripts run against. Nothing you do here touches your real game.

| Control / Panel          | What It Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Seed & New game**      | Starts a fresh deterministic universe from any seed string (default `"1234"`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Load game save…**      | Copies a real saved game (an exported save file, pasted save JSON, or this browser's game save) into the test game, so you can try a script mid-playthrough. Your real save is never changed. A badge shows whether the test game is new or from a save.                                                                                                                                                                                                                                                                                                                                                    |
| **Reset game**           | Puts the test game back to where it started: the seed's new game, or the loaded save. Clears the Game log and run output.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Save**                 | Writes the open script to the library (also Ctrl/Cmd+S).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Check**                | Runs static validation immediately and refreshes the Check pane.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Trial run**            | Executes `main()` once against the current test game **without mutating it**. Shows the returned command, planned engine action(s), projected `memory` preview, instruction usage, and console output.                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Step**                 | Activates the script if needed, runs one real AutoPylot step, applies any planned engine action, and advances the simulation clock until the next state fingerprint change or 10-second heartbeat.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **What the script sees** | The exact fog-safe `Observation`, `legal`, and `memory` the script receives.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Engine truth**         | The full `GameState`, labelled as invisible to scripts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Console**              | Displays `print()` output, VM mode (`IDLE`, `ACTIVE`, `PAUSED`, `FAULT`, `ENDED`), run/command counters, recent commands, and a **Copy dump** button (JSON bundle up to `128 KB` containing source, call stack, memory, last `25` commands, seed, and phase).                                                                                                                                                                                                                                                                                                                                               |
| **Memory**               | Displays the persistent JSON `memory` dictionary, flagging when it is showing a non-committed **Trial preview**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Game log**             | The same Log as **Comms → Log** in the game (type filter, Copy), fed by every engine action the Steps cause, stamped in simulated time (`T+hh:mm:ss`). Keeps the newest 500 entries. Its **PythonVM** filter lists your last 5 Trial runs and Steps, newest first; **Show N trace entries** opens every instruction the VM ran for one run (see [Instruction Trace](VM.md#instruction-trace)), and **Copy** takes the lot. Run a Trial run or Step and the trace of the last run ends at the `Instructions` count the Console shows. Cleared by **Reset game**; Check errors and idle Steps leave no entry. |
| **Reference**            | Toggleable pane listing every live ship command, native query + cost, helper function, host global, and enforced VM limit, with quick links back to `/pybot-docs/`.                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 2. Running Scripts In-Game (`Comms → PyBot`)

Inside Space Exploration PWA, open the bottom drawer to **Comms → PyBot**:

- **Status Panel:** Shows the active AutoPylot script name, current mode (`IDLE`, `ACTIVE`, `PAUSED`, `FAULT`, `ENDED`), run count, commands sent, and fault details if halted.
- **Controls:**
  - **Activate** — checks the selected script and arms AutoPylot (disabled if Check reports any diagnostic).
  - **Pause / Resume** — pauses automation while keeping manual flight enabled, or resumes from `PAUSED` / `FAULT`.
  - **Deactivate** — stops AutoPylot cleanly.
  - **Test now** — runs a read-only trial against your current live game state without dispatching any action.
  - **Reset memory** — clears all keys in AutoPylot's persistent `memory` dictionary after confirmation.
- **Library & Import:** Includes built-in starter scripts (`Starter Miner`, `System Scout`, `Recon Probe Default`) plus paste/file import for `.py` files or exported JSON script bundles. Player scripts are saved in a dedicated IndexedDB database (`pybot_library_db`) so they survive starting a new game run.
- **Console & Logs:** View `print()` lines in the PyBot console panel, and inspect VM telemetry (`PythonVM`, with the instruction trace of the last 5 runs) and Recon Probe output (`Probe`) under **Comms → Log**.

## 3. Controlling AutoPylot via StarBot Chat

You can also inspect and control AutoPylot directly from **Comms → StarBot**:

| StarBot Command                            | Effect                                                            | Confirmation? |
| ------------------------------------------ | ----------------------------------------------------------------- | ------------- |
| `autopylot status` / `pybot status`        | Reports mode, active script, counters, memory keys, and any fault | No            |
| `autopylot dump` / `pybot memory`          | Summarizes persistent memory keys and byte size                   | No            |
| `autopylot scripts` / `pybot list scripts` | Lists available scripts in the in-game library                    | No            |
| `autopylot log` / `pybot console`          | Displays the last 10 lines of the AutoPylot console               | No            |
| `autopylot test` / `pybot dry run`         | Runs a read-only trial without mutating state                     | No            |
| `autopylot run` / `pybot activate`         | Checks and activates the selected script (or Starter Miner)       | Yes           |
| `autopylot script <name>`                  | Checks and activates a named library script                       | Yes           |
| `autopylot pause`                          | Pauses AutoPylot while keeping manual flight enabled              | No            |
| `autopylot resume`                         | Resumes a paused or faulted AutoPylot script                      | No            |
| `autopylot abort` / `autopylot stop`       | Deactivates AutoPylot                                             | No            |
| `autopylot reset memory`                   | Clears all persistent AutoPylot memory keys                       | Yes           |
