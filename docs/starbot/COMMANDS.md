# StarBot Commands

Generated from `src/playkit/ledger.ts`. Do not edit by hand. After you change the ledger, run `UPDATE_DOCS=1 npx vitest run src/playkit/commandsDoc.test.ts` and then `npx prettier --write docs/starbot/COMMANDS.md`.

## Intents (29)

| Action                            | Intent               | Risk     | Example phrases                             |
| --------------------------------- | -------------------- | -------- | ------------------------------------------- |
| `SELECT_BODY`                     | Orbit                | navigate | `orbit <body>`; `fly to <body>`             |
| `ENTER_SPACEPORT`                 | Dock                 | navigate | `dock`; `port`                              |
| `ENGAGE_WARP`                     | Warp                 | spend    | `warp`; `engage warp`; `jump`               |
| `ENTER_MARKET`                    | Market               | navigate | `market`; `open the market`                 |
| `UNDOCK_TO_ORBIT`                 | Undock               | navigate | `undock`; `leave spaceport`                 |
| `LEAVE_MARKET`                    | Leave market         | navigate | `leave market`                              |
| `LEAVE_JOB_BOARD`                 | Leave job board      | navigate | `leave job board`                           |
| `COMPLETE_CONTRACT`               | Complete contract    | navigate | `complete <contract>`                       |
| `DISMISS_EXPIRED_CONTRACT_NOTICE` | Dismiss notice       | navigate | `dismiss notice`                            |
| `EXECUTE_TRADE`                   | Trade                | spend    | `buy 3 <symbol>`; `sell 3 <symbol>`         |
| `CANCEL_HOP`                      | Abort                | risky    | `abort`; `drop out of warp`                 |
| `START_OR_ADVANCE_SCAN`           | Accelerate scan      | navigate | `accelerate scan`; `speed up the scan`      |
| `APPROACH_LANDING`                | Land                 | navigate | `land on <body>`                            |
| `BACK_TO_SYSTEM`                  | Back to system       | navigate | `back to system`                            |
| `ADVANCE_LANDING`                 | Accelerate descent   | navigate | `accelerate descent`                        |
| `ABORT_LANDING`                   | Abort landing        | risky    | `abort landing`                             |
| `SELECT_MINING_ELEMENT`           | Mine                 | spend    | `mine <symbol>`                             |
| `ADVANCE_MINING`                  | Advance mining       | spend    | `advance mining`                            |
| `TAKE_OFF`                        | Take off             | navigate | `take off`                                  |
| `PLOT_ROUTE_NODE`                 | Plot route node      | navigate | `select <system>`; `plot route to <system>` |
| `TAP_ROUTE_NODE`                  | Tap route node       | navigate | `tap <system>`                              |
| `CLEAR_ROUTE`                     | Clear route          | navigate | `clear route`                               |
| `SAVE_ROUTE_SLOT`                 | Save route slot      | navigate | `save route`                                |
| `LOAD_ROUTE_SLOT`                 | Load route slot      | navigate | `load route`                                |
| `SCAN_CURRENT_SYSTEM`             | Scan system          | navigate | `scan system`; `scan`                       |
| `CHART_FRONTIER_EDGE`             | Chart frontier edge  | navigate | `chart <system>`                            |
| `BUY_PROBE`                       | Buy probe            | spend    | `buy probe`                                 |
| `LAUNCH_PROBE`                    | Launch probe         | spend    | `launch probe`                              |
| `DISMISS_PROBE_NOTICE`            | Dismiss probe notice | navigate | `dismiss probe notice`                      |

## Missing intents (8)

Player actions that have no intent yet. W6 must clear this list.

| Action                    |
| ------------------------- |
| `COMPLETE_INSTALL`        |
| `ACCEPT_CONTRACT`         |
| `TIME_SKIP_CLICK`         |
| `MINIGAME_ASSIST`         |
| `ACKNOWLEDGE_PIRATE_LOSS` |
| `CONTINUE_ENDLESS_MODE`   |
| `RESET_NEW_RUN`           |
| `ENTER_JOB_BOARD`         |

## Internal actions (8)

Actions that are never a player command.

| Action                  |
| ----------------------- |
| `TICK`                  |
| `TRIGGER_PIRATE_AMBUSH` |
| `MINIGAME_SUBMIT`       |
| `PIRATE_BREACH`         |
| `TOGGLE_SYSTEM_MENU`    |
| `TOGGLE_DEBUG_CONSOLE`  |
| `DEBUG_SET_CREDITS`     |
| `DEBUG_SET_ENERGY`      |
