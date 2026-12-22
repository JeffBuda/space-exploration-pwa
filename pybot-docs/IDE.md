# PyBot IDE & In-Game Controls

You can author and test PyBot scripts in two places:

1. **[PyBot IDE](/space-exploration-pwa/pybot-ide/)** — a dedicated desktop web workbench with a CodeMirror 6 editor, live static checker, seeded simulator, dual fog/engine state viewer, and persistent script library.
2. **In-Game AutoPylot (`Comms → PyBot` & StarBot)** — run, pause, resume, test, and inspect scripts directly inside your live game session.

## 1. PyBot IDE Overview

PyBot IDE is deployed alongside the game at `/space-exploration-pwa/pybot-ide/` in its own Vite bundle (`vite.pybot-ide.config.ts`) so desktop tooling adds zero bytes to the mobile PWA.

```text
+----------------------------------------------------------------------------------+
| PyBotIDE        [Script v] [New] [Rename] [Import] [Export]   Seed: [1234] [Go]  |
|                                              [Fork save] [Whitespace] [Reference]|
+--------------------------------+-------------------------------------------------+
| CodeMirror 6 Editor            | State Viewer                                    |
|  - Python syntax highlighting  |  - What the script sees (fog-safe Observation)  |
|  - 4-space Tab / Shift-Tab     |  - Engine truth (full GameState, read-only)     |
|  - Live Check squiggles        +-------------------------------------------------+
|                                | [Check]  [Trial run]  [Step]  [Reset]           |
+--------------------------------+-------------------------------------------------+
| Problems (Check)               | Console & Counters       | Memory (JSON)        |
+--------------------------------+--------------------------+----------------------+
```

### Editor & Script Library

- **CodeMirror 6 Editor:** Python syntax highlighting, line numbers, bracket matching, 4-space `Tab` / `Shift-Tab` indentation, automatic conversion of pasted tabs to spaces, and a **Show whitespace** toggle.
- **Live Static Check:** Runs `checkSource()` as you edit, displaying inline diagnostics and populating the **Problems** panel with exact `(line, col)` locations and links to [Language & Keywords](LANGUAGE.md) or the [language ladder](LANGUAGE.md#10-the-ladder-after-v1).
- **IndexedDB Script Library:** Named scripts persist across browser restarts in a dedicated `pybot-ide` IndexedDB database with `languageVersion` validation.
- **Import & Export:** Download any script as a `.py` file with **Export**, or load `.py` files and pasted text with **Import**.

### Simulator Controls & State Inspection

| Control / Panel          | What It Does                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Seed & Apply**         | Generates a fresh deterministic universe from any seed string (default `"1234"`).                                                                                                                                                                                   |
| **Fork save**            | Loads a read-only copy of an exported game save (or same-origin live save) into the simulator without touching your live save.                                                                                                                                      |
| **Check**                | Runs static validation immediately and refreshes the Problems list.                                                                                                                                                                                                 |
| **Trial run**            | Executes `main()` once against the current simulator state **without mutating the game**. Shows the returned command, planned engine action(s), projected `memory` preview, instruction usage, and console output.                                                  |
| **Step**                 | Activates the script if needed, runs one real AutoPylot step, applies any planned engine action, and advances the simulation clock until the next state fingerprint change or 10-second heartbeat.                                                                  |
| **Reset**                | Resets the simulator back to the current seed's initial state and clears transient run logs.                                                                                                                                                                        |
| **State Viewer**         | Compares **What the script sees** (the exact fog-safe `Observation`, `legal`, and `memory`) side-by-side with **Engine truth** (full `GameState`, labelled as invisible to scripts).                                                                                |
| **Console & Fault Dump** | Displays `print()` output, VM mode (`IDLE`, `ACTIVE`, `PAUSED`, `FAULT`, `ENDED`), run/command counters, recent commands, and a **Copy fault dump** button (JSON bundle up to `128 KB` containing source, call stack, memory, last `25` commands, seed, and phase). |
| **Memory**               | Displays the persistent JSON `memory` dictionary, flagging when it is showing a non-committed **Trial preview**.                                                                                                                                                    |
| **Reference**            | Toggleable in-IDE drawer listing every live ship command, native query + cost, helper function, host global, and enforced VM limit, with quick links back to `/pybot-docs/`.                                                                                        |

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
- **Console & Logs:** View `print()` lines in the PyBot console panel, and inspect VM telemetry (`PythonVM`) and Recon Probe output (`Probe`) under **Comms → Log**.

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
