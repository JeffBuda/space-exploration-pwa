# StarBot Commands

Generated from `src/playkit/ledger.ts`. Do not edit by hand. After you change the ledger, run `UPDATE_DOCS=1 npx vitest run src/playkit/commandsDoc.test.ts` and then `npx prettier --write docs/starbot/COMMANDS.md`.

## Intents (38)

| Action                            | Intent               | Risk     | Example phrases                                       |
| --------------------------------- | -------------------- | -------- | ----------------------------------------------------- |
| `ENTER_SPACEPORT`                 | Dock                 | navigate | `dock`; `port`                                        |
| `ENGAGE_WARP`                     | Warp                 | spend    | `warp`; `engage warp`; `jump`                         |
| `CANCEL_HOP`                      | Abort hop            | risky    | `abort hop`; `drop out of warp`                       |
| `TIME_SKIP_CLICK`                 | Skip time            | navigate | `skip time`; `speed up`                               |
| `PLOT_ROUTE_NODE`                 | Plot route node      | navigate | `select <system>`; `plot route to <system>`           |
| `TAP_ROUTE_NODE`                  | Tap route node       | navigate | `tap <system>`                                        |
| `CLEAR_ROUTE`                     | Clear route          | navigate | `clear route`                                         |
| `SAVE_ROUTE_SLOT`                 | Save route slot      | navigate | `save route`                                          |
| `LOAD_ROUTE_SLOT`                 | Load route slot      | navigate | `load route`                                          |
| `SCAN_CURRENT_SYSTEM`             | Scan system          | navigate | `scan system`; `scan`                                 |
| `CHART_FRONTIER_EDGE`             | Chart frontier edge  | navigate | `chart <system>`                                      |
| `LAUNCH_PROBE`                    | Launch probe         | spend    | `launch probe`                                        |
| `DISMISS_PROBE_NOTICE`            | Dismiss probe notice | navigate | `dismiss probe notice`                                |
| `ENTER_MARKET`                    | Market               | navigate | `market`; `open the market`                           |
| `UNDOCK_TO_ORBIT`                 | Undock               | navigate | `undock`; `leave spaceport`                           |
| `LEAVE_MARKET`                    | Leave market         | navigate | `leave market`                                        |
| `ENTER_JOB_BOARD`                 | Job board            | navigate | `job board`; `open the job board`                     |
| `LEAVE_JOB_BOARD`                 | Leave job board      | navigate | `leave job board`                                     |
| `ACCEPT_CONTRACT`                 | Accept contract      | spend    | `accept <contract>`                                   |
| `COMPLETE_CONTRACT`               | Complete contract    | navigate | `complete <contract>`                                 |
| `DISMISS_EXPIRED_CONTRACT_NOTICE` | Dismiss notice       | navigate | `dismiss notice`                                      |
| `EXECUTE_TRADE`                   | Trade                | spend    | `buy <quantity> <symbol>`; `sell <quantity> <symbol>` |
| `BUY_PROBE`                       | Buy probe            | spend    | `buy probe`                                           |
| `SELECT_BODY`                     | Orbit                | navigate | `orbit <body>`; `fly to <body>`                       |
| `START_OR_ADVANCE_SCAN`           | Scan body            | navigate | `scan body <body>`                                    |
| `APPROACH_LANDING`                | Land                 | navigate | `land`; `land on <body>`                              |
| `BACK_TO_SYSTEM`                  | Back to system       | navigate | `back to system`; `leave orbit`                       |
| `ADVANCE_LANDING`                 | Touch down           | navigate | `touch down`; `start landing run`                     |
| `ABORT_LANDING`                   | Abort landing        | risky    | `abort landing`                                       |
| `SELECT_MINING_ELEMENT`           | Mine                 | navigate | `mine <symbol>`                                       |
| `TAKE_OFF`                        | Take off             | navigate | `take off`                                            |
| `COMPLETE_INSTALL`                | Install              | navigate | `install`; `begin mission`                            |
| `ACKNOWLEDGE_PIRATE_LOSS`         | Pay toll             | navigate | `pay the toll`; `pay toll`                            |
| `ACK_DISCOVERY`                   | Close discovery card | navigate | `close discovery card`; `dismiss discovery`           |
| `MINIGAME_ASSIST`                 | Assist               | risky    | `assist`; `use assist`; `take the assist`             |
| `PIRATE_BREACH`                   | Abandon              | risky    | `abandon run`; `give up`; `yield`                     |
| `CONTINUE_ENDLESS_MODE`           | Continue endless     | navigate | `continue endless`; `keep playing`                    |
| `RESET_NEW_RUN`                   | New run              | risky    | `new run`; `start over`                               |

## Reserved commands (6)

Always available. They win over any game verb (D-025).

| Command   | Example phrases            |
| --------- | -------------------------- |
| `stop`    | `stop`                     |
| `repeat`  | `repeat`; `say again`      |
| `more`    | `more`; `next page`        |
| `options` | `options`; `what can i do` |
| `help`    | `help`                     |
| `status`  | `status`; `where am i`     |

## Missing intents (0)

Player actions that have no intent yet. W6 must clear this list.

None.

## Internal actions (12)

Actions that are never a player command.

| Action                        |
| ----------------------------- |
| `TICK`                        |
| `TRIGGER_PIRATE_AMBUSH`       |
| `MINIGAME_SUBMIT`             |
| `ADVANCE_MINING`              |
| `TOGGLE_SYSTEM_MENU`          |
| `TOGGLE_DEBUG_CONSOLE`        |
| `DEBUG_SET_CREDITS`           |
| `DEBUG_SET_ENERGY`            |
| `DEBUG_SET_MINIGAME_PARAM`    |
| `DEBUG_RESET_MINIGAME_PARAMS` |
| `DEBUG_START_MINIGAME`        |
| `MINIGAME_ABORT`              |
