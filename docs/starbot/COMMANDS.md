# StarBot commands

<!-- Generated from src/test/starbot/commandReference.ts. Do not edit by hand. -->
<!-- Regenerate: UPDATE_STARBOT_COMMANDS=1 npx vitest run src/test/starbot/commandReference.test.ts -->

Every phrase below is run through the real StarBot parser and chat session by a unit test
(`src/test/starbot/commandReference.test.ts`), so this list cannot drift from what StarBot does.
Each row is one command. `Command` is the name StarBot uses inside (its `kind`), `Engine action` is what the
game engine is asked to do, and the last column holds the phrases that trigger it. All phrases on a row mean the
same thing; the first is the canonical form.

## How StarBot reads a line

- Case, punctuation, apostrophes and the words `please`, `the`, `my` and `a` do not matter:
  `Status!` and `STATUS` are `status`; `what's the time?` and `WHATS TIME` are the same line.
- Polite frames are dropped: `can you scan`, `could you scan`, `please scan`, `I want to mine iron`.
- System, body and element names are matched by name, prefix or symbol, and close typos are corrected
  (`mine Fe`, `mine iron`). Only systems and bodies you have charted can be named.
- `ls` is the short form of `list` everywhere (`ls cargo` is `list cargo`).
- Short common words (`time`, `date`, `route`, `chart`, `systems`, `clear`, `list`, `ls …`) are commands only
  when they are the whole line. `route Kepler-186` plots a stop, and `advance time` still waits.
- A question, a suggestion, a negation or an "if" never runs an order. `Can you clear?` says it is possible;
  `Don't scan` does nothing. Questions about read-only things are answered at once.
- Examples use the test sector: systems Sol and Kepler-186, the planet Earth, the element iron.

## Ship and chat

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **status**<br>`status` | Ship status card: screen, location, the running activity, credits, energy, cargo, probes. | — | No. Answers at once. | `status` · `ship status` · `check status` |
| **where**<br>`where` | The system and screen you are on, or the transit leg. Also answers when the warp ends. | — | No. Answers at once. | `where` · `location` · `check location` · `when will we arrive` · `when do we arrive` · `when will we get there` · `when do we get there` · `when will we be there` · `when are we there` · `when is our arrival` · `when is eta` · `when does warp end` · `when does warp finish` · `when will warp end` · `when will warp finish` · `when is warp over` · `when does hop end` · `when does hop finish` · `when will hop end` · `when will hop finish` · `when is hop over` · `do you know when we arrive` · `can you tell me when we arrive` · `i wonder when we get there` |
| **cargo**<br>`cargo` | What is in the hold. | — | No. Answers at once. | `cargo` · `inventory` · `check cargo` · `show inventory` · `list cargo` · `ls cargo` · `list card` · `ls card` |
| **energy**<br>`energy` | Energy now, and what the plotted route needs. | — | No. Answers at once. | `energy` · `fuel` · `check energy` |
| **list energy**<br>`energy_log` | Energy now, and the five most recent warp hops that spent Energy, newest first. | — | No. Answers at once. | `list energy` · `ls energy` · `recent energy` |
| **credits**<br>`credits` | Your credit balance. | — | No. Answers at once. | `credits` · `balance` · `how many credits` · `how many credits do i have` |
| **list credits**<br>`credits_log` | The five most recent credit movements from the financial ledger, under your balance. | — | No. Answers at once. | `list credits` · `ls credits` · `recent credits` · `show credits` |
| **codex**<br>`codex` | How many elements you have discovered. | — | No. Answers at once. | `codex` · `check codex` · `list codex` · `ls codex` |
| **expenses**<br>`expenses` | Recent money out from the financial ledger, plus the pending maintenance bill. | — | No. Answers at once. | `expenses` · `ls expenses` · `list expenses` · `show expenses` · `recent expenses` |
| **income**<br>`income` | Recent money in from the financial ledger. | — | No. Answers at once. | `income` · `ls income` · `list income` · `show income` · `recent income` |
| **finances**<br>`finances` | Balance, bankruptcy limit, hourly maintenance rate, pending bill and runway. Also answers when you would go bankrupt. | — | No. Answers at once. | `finances` · `financials` · `maintenance` · `runway` · `show finances` · `ls finances` · `list finances` · `show maintenance` · `list maintenance` · `ls maintenance` · `when will i go bankrupt` · `when do i go bankrupt` · `when will we go bankrupt` · `when do we go bankrupt` · `do you know when i go bankrupt` |
| **goals**<br>`goals` | Milestones unlocked and the next goal. | — | No. Answers at once. | `goals` · `achievements` · `check goal` · `check goals` · `list goals` · `ls goals` |
| **help**<br>`help` | Phase-scoped help: what fits the current screen, plus the help topics. | — | No. Answers at once. | `help` · `help me` · `commands` · `command list` · `commands list` · `list commands` · `ls commands` · `what can i say` · `show examples` · `how do i use starbot` |
| **help navigation**<br>`help` | Navigation commands from the catalog: plotting, warp, chart and telemetry. | — | No. Answers at once. | `help navigation` · `help nav` · `help system` |
| **help scanning & mining**<br>`help` | Scanning and mining commands: scan, orbit, land, takeoff and mine. | — | No. Answers at once. | `help mining` · `help scan` |
| **help market**<br>`help` | Market commands: port, market, buy, sell and undock. | — | No. Answers at once. | `help market` · `help trade` |
| **help probes**<br>`help` | Probe commands: buy and launch probes, and asking about flying ones. | — | No. Answers at once. | `help probes` · `help probe` |
| **help contracts**<br>`help` | Contract commands: listing, inspecting, accepting and turning in jobs. | — | No. Answers at once. | `help contracts` · `help jobs` |
| **help all**<br>`help` | Every command category StarBot understands, from the catalog. | — | No. Answers at once. | `help all` · `list all commands` |
| **time**<br>`time` | Your local time and time zone, from the clock of the device. | — | No. Answers at once. | `time` · `time now` · `clock` · `current time` · `what time is it` · `what's the time` · `what is the time` |
| **date**<br>`date` | Your local date and time zone, from the clock of the device. | — | No. Answers at once. | `date` · `today` · `current date` · `today's date` · `what's the date` · `what is the date` · `what day is it` |
| **clear**<br>`clear_chat` | Empties the chat and forgets what "it" and "that one" meant. The game is untouched. | — | No. Runs at once. | `clear` · `clear chat` · `clear screen` · `clear history` · `cls` |
| **copy the chat**<br>`export` | Copies the conversation to the clipboard. The chat reports whether it worked. (after `status`) | — | No. Answers at once. | `export` · `copy` · `copy this chat` · `copy the chat log` · `copy our conversation` |
| **download the chat**<br>`export_file` | Downloads the conversation to a text file. | — | No. Answers at once. | `download` · `save` · `download transcript` · `save transcript to file` · `export --file` |
| **exits**<br>`exits` | Names the current screen and sub-state, then every phrase that moves the ship out of this phase, with its destination. | — | No. Answers at once. | `exits` · `where can i go` · `what are my options` · `options` |

## Lists

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **list**<br>`list_menu` | Says what `list` can show. `ls` is the short form of `list` everywhere. | — | No. Answers at once. | `list` · `ls` |
| **list bodies**<br>`local_bodies` | The planets and moons of this system, and whether each is scanned. | — | No. Answers at once. | `what's here` · `what is here` · `what's in this system` · `what is in this system` · `what's at this system` · `what is at this system` · `list bodies` · `list planets` · `ls bodies` · `ls planets` |
| **list moons**<br>`local_moons` | Only the moons of this system. | — | No. Answers at once. | `moons` · `list moons` · `ls moons` |
| **list mine**<br>`minables_here` | What can be mined here. An unscanned body shows nothing. | — | No. Answers at once. | `what can i mine here` · `what can i mine` · `what elements can i mine here` · `what resources are here` · `what elements are here` · `available elements` · `available resources` · `list mine` · `ls mine` |
| **list probes**<br>`probes` | Probes in the hold and in flight. | — | No. Answers at once. | `probes` · `probe inventory` · `probe count` · `probe counts` · `list probes` · `list probe` · `ls probes` · `ls probe` |
| **list contracts**<br>`contracts_available` | The Job Board of the port you are at. | — | No. Answers at once. | `list contracts` · `ls contracts` · `what contracts are available here` |
| **loans**<br>`loans` | Active loans with payoff figures, plus this port's loan offers when docked at a bank. | — | No. Answers at once. | `loans` · `debt` · `bank` · `loan status` · `interest` · `ls loans` · `list loans` · `show loans` · `loan offers` |
| **colonies**<br>`colonies` | The mining colonies you have, each with its profit share. | — | No. Answers at once. | `colonies` · `list colonies` · `ls colonies` · `colony list` · `colonies list` |
| **my contracts**<br>`contracts_active` | The contracts you have accepted, and which are ready to turn in here, with the time each has left. Also answers when a contract is due. | — | No. Answers at once. | `show my contracts` · `what contracts do i have` · `my contracts` · `active contracts` · `when is my contract due` · `when are my contracts due` · `when does my contract expire` · `when do my contracts expire` · `when does my contract run out` · `when do my contracts run out` · `when is my contract deadline` · `when are my contract deadlines` |

## Map and route

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **chart**<br>`chart` | The charted systems one hyperlane away, nearest first, with distance, energy and time. | — | No. Answers at once. | `chart` · `list chart` · `ls chart` · `nearby` · `nearby systems` · `list nearby` |
| **systems**<br>`systems` | Every system on your chart, by name, with whether you have scanned it. | — | No. Answers at once. | `systems` · `list systems` · `ls systems` · `known systems` · `all systems` |
| **open the nav**<br>`nav` | The NAV overview: where you are, the course so far and the numbered next hops. It never changes the course. | — | No. Answers at once. | `nav` · `navigation` · `open nav` · `open navigation` · `open nav panel` · `nav panel` · `star map` · `open map` · `open star map` · `show map` · `map` · `plan route` · `plan a new route` · `plan a course` · `let's plan a new route` · `let's plan a course` · `chart a course` |
| **next hops**<br>`next_hops` | The numbered systems one charted lane from the end of the course, nearest first, with distance, energy, time and tags. Lanes back onto the course are left out. | — | No. Answers at once. | `next` · `next hop` · `next hops` · `next stops` · `list next` · `ls next` |
| **lanes**<br>`lanes` | Every charted lane once, with its distance in light-years, and which lie on the course. | — | No. Answers at once. | `lanes` · `list lanes` · `ls lanes` · `hyperlanes` · `list hyperlanes` · `show lanes` |
| **lanes of a system**<br>`inspect` | Only the charted lanes of one system, nearest first. | — | No. Answers at once. | `lanes of Kepler-186` · `lanes from Kepler-186` · `lanes at Kepler-186` · `list lanes of Kepler-186` · `ls lanes of Kepler-186` |
| **new course**<br>`new_course` | Empties the course and lists where a new one can start. With no course plotted it only lists the next hops. | `CLEAR_ROUTE` | No. Runs at once. | `new course` · `new route` · `start a new course` · `start a new route` · `let's start a new course` · `let's start a new route` · `plot a new course` · `plot a new route` · `begin a new course` |
| **add a numbered hop**<br>`select` | Adds the Nth system of the last "next" list to the course. | `PLOT_ROUTE_NODE` | No. Runs at once. | `add 1` · `select 1` |
| **route**<br>`route_list` | The route you have plotted, leg by leg. `route <system>` plots a stop instead. | — | No. Answers at once. | `route` · `routes` · `list route` · `ls route` · `show route` · `current route` |
| **plot a stop**<br>`select` | Adds the system (and any charted lanes to it) to the route. | `PLOT_ROUTE_NODE` | No. Runs at once. | `select Kepler-186` · `route Kepler-186` · `plot route Kepler-186` · `plot Kepler-186` · `navigate Kepler-186` · `take me to Kepler-186` · `go to Kepler-186` · `head to Kepler-186` · `add Kepler-186` |
| **remove a stop**<br>`deselect` | Removes the system and every later stop from the route. | `CLEAR_ROUTE` | No. Runs at once. | `deselect Kepler-186` · `unselect Kepler-186` · `remove Kepler-186` |
| **undo**<br>`undo` | Removes the last stop of the route. | `CLEAR_ROUTE` | No. Runs at once. | `undo` · `deselect` · `remove last` |
| **save route**<br>`save_route` | Saves the route to the slot. | `SAVE_ROUTE_SLOT` | Yes. Asks "Proceed?". | `save route` · `store route` |
| **load route**<br>`load_route` | Loads the saved course into the chart. | `LOAD_ROUTE_SLOT` | Yes. Asks "Proceed?". | `load route` · `load saved course` |
| **clear route**<br>`clear_route` | Empties the route. | `CLEAR_ROUTE` | Yes. Asks "Proceed?". | `clear route` · `reset route` |
| **system telemetry**<br>`info` | A card for the system: bodies, stars, distance from here. Unvisited details say so. | — | No. Answers at once. | `tell me about Kepler-186` · `info Kepler-186` · `inspect Kepler-186` · `telemetry Kepler-186` · `what's at Kepler-186` · `how far is Kepler-186` · `how far away is Kepler-186` |

## Flight

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **warp**<br>`warp` | Starts the jump along the route. | `ENGAGE_WARP` | Yes. Asks "Proceed?". | `warp` · `engage` · `depart` |
| **abort**<br>`abort` | Aborts the landing run and returns to orbit, losing the probe. | `ABORT_LANDING` | Yes. Asks "Proceed?". | `abort` · `abort landing` · `abandon run` |
| **give up a minigame**<br>`abort` | Gives up any other minigame run and holds the loss for acknowledgement. | `MINIGAME_ABORT` | Yes. Asks "Proceed?". | `give up` |
| **scan**<br>`scan` | Scans the system, or speeds up the scan of the body you are orbiting. | `SCAN_CURRENT_SYSTEM` | No. Runs at once. | `scan` · `scan the system` · `scan this system` |
| **scan frontier**<br>`scan_frontier` | Never scans: a system is only scanned from inside it. It names the unscanned frontier systems on your chart and how to fly to one. "scan" scans the system you are in. | — | No. Runs at once. | `scan frontier` · `scan frontier Tesla` |
| **orbit a body**<br>`orbit` | Flies to orbit a planet or moon of this system. | `SELECT_BODY` | No. Runs at once. | `orbit Earth` · `fly to orbit Earth` |
| **orbit a located body**<br>`orbit` | A body named with its system ("in Hawking") resolves inside that system; from elsewhere the flight planner explains where it is. | — | No. Runs at once. | `orbit Hawking c-1 in Hawking` |
| **wait**<br>`wait` | Lets the running timer finish, or recharges to full when nothing is running. | `TICK` | No. Runs at once. | `wait` · `wait for energy` · `wait for recharge` · `recharge` · `advance time` · `fast forward` · `accelerate` |
| **wait a number of seconds**<br>`wait` | Waits that long, never past the end of the running timer. | `TICK` | No. Runs at once. | `wait 90 seconds` · `wait 90s` · `wait 90` |
| **wait a number of minutes**<br>`wait` | Waits that many minutes, never past the end of the running timer. | `TICK` | No. Runs at once. | `wait 2 minutes` · `wait 2m` · `wait 2 mins` |
| **start the run**<br>`start` | Finishes the install screen and starts the run. | `COMPLETE_INSTALL` | Yes. Asks "Proceed?". | `start run` · `start game` · `new game` · `finish install` · `complete install` · `start` · `begin` |
| **accept a pirate toll**<br>`continue` | Closes the pirate-loss screen. | `ACKNOWLEDGE_PIRATE_LOSS` | Yes. Asks "Proceed?". | `continue` · `acknowledge` · `resume` · `okay` · `ok` |
| **take the d100 assist**<br>`roll` | Rolls the d100 assist in a minigame instead of playing it, and claims its result in the same step. With none on screen it says so. | — | No. Runs at once. | `roll` · `roll d100` · `d100` · `take d100 assist` · `take d100` · `assist` · `minigame assist` · `auto resolve` |
| **acknowledge a held result**<br>`acknowledge_result` | Applies the held minigame result when the player acknowledges it. With none held it says so. | `MINIGAME_ACKNOWLEDGE_RESULT` | No. Runs at once. | `acknowledge result` · `apply result` · `accept result` |
| **continue endless**<br>`continue_endless` | Keeps playing the victorious sector in Endless Mode. | `CONTINUE_ENDLESS_MODE` | Yes. Asks "Proceed?". | `continue endless` · `keep playing` · `continue in endless mode` · `endless mode` |
| **new run**<br>`new_run` | Erases the finished run and starts a new sector. | `RESET_NEW_RUN` | Yes. Asks "Proceed?". | `new run` · `start over` · `restart run` |

## Surface and mining

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **colony status**<br>`colony_status` | Whether this body has a colony or an establishment, and what to do next. | — | No. Answers at once. | `colony status` · `colony` · `can i build a colony here?` |
| **establish colony**<br>`colony_establish` | Starts a colony on the body you orbit: pays the upfront cost, then counts up its profit share. | `ESTABLISH_COLONY` | Yes. Asks "Proceed?". | `establish colony` · `build colony` · `start colony` |
| **finish colony**<br>`colony_finish` | Locks in the profit share earned so far and activates the colony. | `FINISH_COLONY` | Yes. Asks "Proceed?". | `finish colony` · `complete colony` |
| **remove colony**<br>`colony_remove` | Removes the colony on the body you orbit, or cancels its build. Nothing is refunded. | `REMOVE_COLONY` | Yes. Asks "Proceed?". | `remove colony` · `abandon colony` · `cancel colony` |
| **land**<br>`land` | Starts the probe lander for the body you orbit. | `APPROACH_LANDING` | Yes. Asks "Proceed?". | `land` · `descend` |
| **take off**<br>`takeoff` | Returns to orbit. | `TAKE_OFF` | Yes. Asks "Proceed?". | `takeoff` · `take off` · `lift off` |
| **back to the system**<br>`back` | Leaves orbit and returns to the system screen. | `BACK_TO_SYSTEM` | Yes. Asks "Proceed?". | `back to system` · `return to system` · `leave orbit` · `exit orbit` · `back` |
| **leave**<br>`leave` | Steps one level back: take off when landed, back to the system hub from orbit, undock at a spaceport. With nowhere to step back to, it says so and offers what fits here. | `TAKE_OFF` | Yes. Asks "Proceed?". | `leave` · `leave here` |
| **mine an element**<br>`mine` | Starts mining it at once. With no element, StarBot asks which one. | `SELECT_MINING_ELEMENT` | No. Runs at once. | `mine iron` · `mine Fe` · `mining iron` · `start mining iron` · `extract iron` |

## Hacked bots

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **hack bot**<br>`hack_breach` | Breaches the freighter docked at your node for 30 credits: opens Password Haxr, and cracking its cipher (or winning the Flip a Quark roll) hacks the bot. A miss leaves it as it was. | `HACK_BOT_BREACH` | Yes. Asks "Proceed?". | `hack bot` · `breach transponder` |
| **show bot script**<br>`hack_script` | Shows the script of the hacked freighter at your node. | — | No. Answers at once. | `show bot script` · `list bot script` · `read bot script` |
| **save bot script to note**<br>`hack_copy_script` | Saves the hacked freighter's script to a new note. | `HACK_BOT_COPY_TO_NOTE` | Yes. Asks "Proceed?". | `save bot script to note` · `copy bot script to note` |
| **clear bot script**<br>`hack_disable` | Replaces the script with one that waits at its port and does nothing, and saves it. | `HACK_BOT_ARM` | Yes. Asks "Proceed?". | `clear bot script` · `disable bot` |
| **replace settlement account**<br>`hack_swap_account` | Sets the hacked freighter's settlement to your account: you pay for each load and receive the whole sale. | `HACK_BOT_SET_SETTLEMENT` | Yes. Asks "Proceed?". | `replace settlement account` · `use my account for settlement` |
| **skim bot profit**<br>`hack_skim` | Sets the hacked freighter's settlement to a skim: its own account pays for each load and you receive the profit of each sale. | `HACK_BOT_SET_SETTLEMENT` | Yes. Asks "Proceed?". | `skim bot profit` · `use skim settlement` |
| **list hacked bots**<br>`hack_list` | Lists every bot you have hacked with its status, place, hold, settlement and earnings. | — | No. Answers at once. | `list hacked bots` · `show hacked bots` |
| **bot status**<br>`hack_status` | Shows the status of the hacked freighter docked at your node. | — | No. Answers at once. | `bot status` · `show bot status` |
| **bot fault**<br>`hack_fault` | Lists the hacked bots that are faulted, with the line and the cause. | — | No. Answers at once. | `bot fault` · `show bot faults` |
| **bot earnings**<br>`hack_earnings` | Shows what each hacked bot has earned for you. | — | No. Answers at once. | `bot earnings` · `show bot earnings` |
| **pause bots**<br>`hack_pause` | Pauses every running hacked bot. A bot finishes a flight under way, then waits. | `HACK_BOT_PAUSE` | Yes. Asks "Proceed?". | `pause bots` · `pause hacked bots` |
| **resume bots**<br>`hack_resume` | Resumes every paused hacked bot. | `HACK_BOT_RESUME` | Yes. Asks "Proceed?". | `resume bots` · `resume hacked bots` |

## Port and trading

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **take a loan**<br>`loan_take` | Borrows offer #1 from this port's bank on the quoted fixed term, billed hourly. | `TAKE_LOAN` | Yes. Asks "Proceed?". | `take loan 1` |
| **pay off a loan**<br>`loan_payoff` | Settles the numbered active loan in full today; unearned future interest is waived. Works anywhere. | `PAYOFF_LOAN` | Yes. Asks "Proceed?". | `payoff loan 1` · `repay loan 1` |
| **pay off all loans**<br>`loan_payoff` | Settles every active loan in full today. | `PAYOFF_LOAN` | Yes. Asks "Proceed?". | `payoff loan all` · `repay loan all` |
| **open bank**<br>`bank_open` | Opens the spaceport bank from the concourse. Bare "bank" is the loan report. | `ENTER_BANK` | No. Runs at once. | `open bank` · `enter bank` · `go to bank` · `visit bank` |
| **leave bank**<br>`bank_leave` | Leaves the bank for the spaceport concourse ("port" does the same). | `LEAVE_BANK` | No. Runs at once. | `leave bank` · `exit bank` · `close bank` |
| **play cargo snag**<br>`play_cargo_snag` | Starts the Cargo Snag minigame from the spaceport concourse. | `START_MINIGAME` | Yes. Asks "Proceed?". | `play cargo snag` · `cargo snag` |
| **dock**<br>`port` | Enters the spaceport of this system. | `ENTER_SPACEPORT` | No. Runs at once. | `port` · `spaceport` · `dock` |
| **market**<br>`market` | Opens the market of the port. | `ENTER_MARKET` | No. Runs at once. | `market` |
| **undock**<br>`undock` | Leaves the spaceport, unless the forgotten power-up password gates the hatch: then breach it or roll the d100 to undock. | `UNDOCK_TO_ORBIT` | No. Runs at once. | `undock` · `leave spaceport` · `leave port` · `depart spaceport` · `exit spaceport` |
| **buy**<br>`buy` | Buys units at the port price. | `EXECUTE_TRADE` | Yes. Asks "Proceed?". | `buy 3 iron` · `purchase 3 iron` · `buy 3 Fe` |
| **sell**<br>`sell` | Sells units from the hold. | `EXECUTE_TRADE` | Yes. Asks "Proceed?". | `sell 2 iron` · `sell 2 Fe` |
| **buy probes**<br>`buy_probe` | Buys Recon Probes of a tier (mk1/recon, mk2, or mk3). | `BUY_PROBE` | Yes. Asks "Proceed?". | `buy 2 recon probes` · `buy 2 recon probe` · `buy 2 recon mk1 probes` |
| **element price at the market**<br>`element_price` | Live Bid/Ask for one element at the docked Spaceport Market. | — | No. Answers at once. | `what does iron cost` · `price of iron` · `how much is iron worth` |
| **element price away from the market**<br>`element_price` | Away from the market no live Bid/Ask is quoted; StarBot says docking at a Spaceport Market is required. | — | No. Answers at once. | `what does iron cost at Sol` · `price of iron at Sol` |

## Probes

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **launch a probe**<br>`probe` | Launches a probe along a heading (N, NE, E, SE, S, SW, W, NW). Always confirms, names the probe (the next explorer name, such as Armstrong-1) and highlights any bearing fallback. | `LAUNCH_PROBE` | Yes. Asks "Proceed?". | `probe recon NE` · `launch probe recon NE` · `launch recon probe northeast` · `probe mk1 NE` |
| **probe status**<br>`probe_detail` | Where one active probe is, its range, turn index, and discoveries. | — | No. Answers at once. | `status of probe 1` · `probe 1 status` |
| **probe catalog**<br>`probe_detail` | Systems revealed, bodies scanned, and elements cataloged by one probe. | — | No. Answers at once. | `probe 1 catalog` · `catalog of probe 1` |
| **probe fault**<br>`probe_detail` | Fault diagnostics for one probe, or confirmation that it has no fault. | — | No. Answers at once. | `probe 1 fault` · `fault of probe 1` |
| **probe findings**<br>`probe_detail` | What one probe has found, by name: systems, bodies and elements, from the record it keeps. | — | No. Answers at once. | `what has probe 1 found` · `what did probe 1 find` |
| **probe route**<br>`probe_detail` | Where one probe has been. | — | No. Answers at once. | `where has probe 1 been` · `where did probe 1 go` |
| **probe range**<br>`probe_detail` | How much range one probe has left. | — | No. Answers at once. | `how much fuel does probe 1 have left` · `how much range does probe 1 have left` |
| **probe location**<br>`probe_detail` | Where one probe is: its last system, next stop and heading, or where it lost contact. Also answers when it arrives. Name a probe as `Magellan-1`, `magellan 1`, `magellan one` or `magellan dash one`, or just `magellan` when only one probe has that name. | — | No. Answers at once. | `where is amundsen-1` · `where is amundsen one` · `find amundsen 1` · `locate amundsen dash one` · `when will amundsen-1 arrive` · `when does amundsen-1 reach the next system` · `i wonder when amundsen-1 will arrive` |
| **probe log**<br>`probe_detail` | The newest lines of one probe's log, flying or lost. | — | No. Answers at once. | `logs of aldrin-1` · `aldrin 1 logs` · `what did aldrin-1 log` |
| **probe launch facts**<br>`probe_detail` | Class, launch point and heading of one probe. Also answers when it launched. | — | No. Answers at once. | `launch facts of aldrin-1` · `aldrin 1 launch facts` · `where was aldrin one launched from` · `when was aldrin-1 launched` · `when did aldrin-1 launch` · `when was aldrin one launched` · `do you know when aldrin-1 was launched` · `can you tell me when aldrin-1 was launched` · `tell me when aldrin-1 was launched` |
| **probe lost contact**<br>`probe_detail` | When one probe lost contact, with the reason and the game time. | — | No. Answers at once. | `when did aldrin-1 lose contact` · `when was aldrin-1 lost` · `when did aldrin-1 go dark` · `when did we lose contact with aldrin-1` · `could you tell me when did aldrin-1 lose contact` |
| **probe state list**<br>`probe_list` | Probes by state: `lost`, `flying` (in flight), `faulted` or `active` (every probe still out). Also answers how many. | — | No. Answers at once. | `list lost probes` · `which probes have lost contact` · `how many probes have i lost` |
| **probe flying list**<br>`probe_list` | The probes still in flight. | — | No. Answers at once. | `list flying probes` · `how many probes are flying` · `which probes are in flight` |
| **probe finders**<br>`probe_list` | Which probes cataloged one element, flying or lost. | — | No. Answers at once. | `which probes found iron` · `who found iron` · `which probe found iron` |

## AutoPylot

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **autopylot status**<br>`pybot_status` | Mode, script name, charter progress, runs, commands, memory keys, and fault if any. Changes nothing. | — | No. Answers at once. | `autopylot status` · `autobot status` · `pybot status` · `is autopylot running?` · `is autobot running?` · `autopylot` · `autobot` · `pybot` |
| **autopylot survey**<br>`pybot_launch_charter` | Launches the editable AutoBot Survey Charter script to survey N reachable systems safely. Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot survey 3 systems` · `autobot survey 3 systems` · `autobot survey` |
| **autopylot scan system**<br>`pybot_launch_charter` | Launches a single-system scan charter on the current star system. Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot scan system` · `autobot scan system` · `autobot scan this system` |
| **autopylot scan bodies**<br>`pybot_launch_charter` | Launches a local body or planet scan charter in the current system. Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot scan planets` · `autobot scan planets` |
| **autopylot route and scan**<br>`pybot_launch_charter` | Routes safely around known pirate lanes to a revealed system and scans it. Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot route to Kepler-186 and scan` · `autobot route to Kepler-186 and scan` |
| **autopylot standing orders**<br>`pybot_orders` | Updates live AutoPylot standing orders in memory (energy reserve, max hops, body filter, stop rules, d100 assist) without overwriting custom Python. | `PYBOT_PATCH_MEMORY` | No. Runs at once. | `autopylot keep 25 energy` · `autobot keep 25 energy` · `autobot reserve 25 en` |
| **autopylot dump**<br>`pybot_dump` | Formatted summary of AutoPylot persistent memory keys and byte size. Changes nothing. | — | No. Answers at once. | `autopylot dump` · `autobot dump` · `pybot dump` · `autopylot memory` · `pybot memory` |
| **autopylot run**<br>`pybot_activate` | Activates the current/selected AutoPylot script (or AutoBot Survey Charter when idle). Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot run` · `autobot run` · `pybot activate` |
| **autopylot script**<br>`pybot_activate` | Checks a named library script and activates it. Asks first. | `PYBOT_ACTIVATE` | Yes. Asks "Proceed?". | `autopylot script Auto-Miner & Port Seller` · `pybot activate Auto-Miner & Port Seller` |
| **autopylot pause**<br>`pybot_pause` | Pauses the running AutoPylot script while keeping manual flight enabled. | `PYBOT_PAUSE` | No. Runs at once. | `autopylot pause` · `pause autopylot` · `autobot pause` · `pause autobot` · `pybot pause` |
| **autopylot resume**<br>`pybot_resume` | Resumes a paused or faulted AutoPylot script. | `PYBOT_RESUME` | No. Runs at once. | `autopylot resume` · `resume autopylot` · `autobot resume` · `pybot resume` |
| **autopylot quit**<br>`pybot_deactivate` | Stops AutoPylot and keeps your credits, cargo, contracts, location and map. Asks first. | `PYBOT_DEACTIVATE` | Yes. Asks "Proceed?". | `autopylot quit` · `quit autopylot` · `autopylot abort` · `autobot stop` · `stop autobot` · `pybot deactivate` · `autopylot stop` · `pybot stop` |
| **autopylot help**<br>`pybot_help` | Explains AutoPylot: starting, pausing, resuming, quitting, editing, faults and the StarBot commands. Changes nothing. | — | No. Answers at once. | `autopylot help` · `help autopylot` · `autopylot guide` · `how does autopylot work` |
| **autopylot edit**<br>`pybot_open` | Opens the PyBot tab in the bottom drawer to edit, test and activate scripts. Changes nothing. | — | No. Answers at once. | `autopylot edit` · `edit autopylot` · `open autopylot` · `show autopylot tab` |
| **autopylot test**<br>`pybot_test` | Runs a read-only trial on the active script (or AutoBot Survey Charter) without mutating state. | — | No. Answers at once. | `autopylot test` · `autobot test` · `pybot test` · `autopylot trial` · `pybot dry run` |
| **autopylot reset memory**<br>`pybot_reset_memory` | Clears all keys in AutoPylot persistent memory. Asks first. | `PYBOT_RESET_MEMORY` | Yes. Asks "Proceed?". | `autopylot reset memory` · `autobot reset memory` · `pybot reset memory` · `pybot clear memory` |
| **autopylot scripts**<br>`pybot_list_scripts` | Lists scripts currently available in the AutoPylot library. | — | No. Answers at once. | `autopylot scripts` · `autobot scripts` · `pybot scripts` · `pybot list scripts` |
| **autopylot log**<br>`pybot_log` | Shows the last 10 lines of the AutoPylot console (or reports that it is empty). | — | No. Answers at once. | `autopylot log` · `autobot log` · `pybot log` · `autopylot console` · `pybot console` |

## Contracts

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **sort contracts**<br>`contracts_available` | The Job Board, ordered by payout, deposit, hops or deadline. | — | No. Answers at once. | `sort contracts by payout` |
| **find contracts**<br>`contracts_available` | The Job Board filtered by destination, element, payout or deadline. | — | No. Answers at once. | `find contracts to Kepler-186` |
| **inspect a contract**<br>`contract_info` | One contract of the Job Board by its number: passenger, route, pay and deposit. | — | No. Answers at once. | `inspect contract 1` · `tell me about contract 1` |
| **accept a contract**<br>`contract_accept` | Takes the contract and pays its deposit. `buy` and `take` mean the same here. | `ACCEPT_CONTRACT` | Yes. Asks "Proceed?". | `accept contract 1` · `buy contract 1` · `take contract 1` |
| **turn in a contract**<br>`contract_complete` | Delivers it at its destination and collects the pay and deposit. | `COMPLETE_CONTRACT` | No. Runs at once. | `complete contract 1` · `complete delivery` · `turn in contract 1` |
| **can I accept a contract**<br>`contract_accept_check` | Says whether the contract can be accepted now. Accepts nothing. | — | No. Answers at once. | `can i accept contract 1` |
| **can I turn in a contract**<br>`contract_complete_check` | Says whether a contract is ready to turn in here. Turns in nothing. | — | No. Answers at once. | `can i complete my contract here` |

## Inspection

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **planets of a system**<br>`inspect` | How many bodies a charted system has. Unscanned details stay hidden. | — | No. Answers at once. | `what planets are here` · `what bodies are here` · `what planets are in Sol` · `what planets are at Sol` · `planets in Sol` · `bodies of Sol` · `moons in Sol` · `list planets in Sol` · `ls bodies in Sol` |
| **space base**<br>`inspect` | Whether the system has a space base. | — | No. Answers at once. | `is there a space base here` · `is there a space base at Sol` · `is there a base at Sol` |
| **contracts of a system**<br>`inspect` | How many jobs a visited system has posted. | — | No. Answers at once. | `what contracts are available at Kepler-186` |
| **market of a system**<br>`inspect` | How many elements the port of a visited system quotes. | — | No. Answers at once. | `what elements are for sale` · `what elements are for sale here` · `what elements are for sale at Sol` |
| **inspect a body**<br>`body_info` | A planet or moon: its kind and, once scanned, its minables. | — | No. Answers at once. | `inspect Earth` · `info on Earth` · `tell me about Earth` |
| **inspect a located body**<br>`body_info` | A body named with its system ("Hawking c-1 in Hawking") resolves inside that revealed system. | — | No. Answers at once. | `tell me about Hawking c-1 in Hawking` |

## Questions and advice

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **who are you**<br>`identity` | StarBot introduces itself. | — | No. Answers at once. | `who are you` · `what are you` · `what's your name` |
| **how do I win**<br>`win` | The win condition and how far along you are. | — | No. Answers at once. | `how do i win` · `win conditions` · `what is the goal` |
| **where am I**<br>`location` | Where you are, in a sentence. | — | No. Answers at once. | `where am i` · `where are we` · `what system is this` |
| **how do I scan**<br>`howto` | How scanning works, for the screen you are on. | — | No. Answers at once. | `how do i scan` · `how to scan` |
| **how do I mine**<br>`howto` | How mining works, for the screen you are on. | — | No. Answers at once. | `how do i mine` · `how to mine` |
| **how do I trade**<br>`howto` | How trading works, for the screen you are on. | — | No. Answers at once. | `how do i trade` · `how to trade` |
| **how do I plot a route**<br>`howto` | How routes work. | — | No. Answers at once. | `how do i plot a route` · `how to plot a route` |
| **how do I warp**<br>`howto` | How warping works, for the screen you are on. | — | No. Answers at once. | `how do i warp` · `how to warp` |
| **how do contracts work**<br>`howto` | How contracts work. | — | No. Answers at once. | `how do i use contracts` · `how do contracts work` |
| **give me a hint**<br>`advice` | A gentle hint. Asking again makes it more specific. | — | No. Answers at once. | `i'm stuck` · `give me a hint` · `i need a hint` |
| **what should I do next**<br>`advice` | Offers a short plan of the next steps with the ship time they take. Nothing moves until you say yes; then the whole plan runs at once and StarBot reports what it gained. A plan never buys, sells, borrows or accepts a contract, and it stops at pirates. With no plan to offer, StarBot names the one next move. | — | No. Answers at once. | `what should i do next` · `what now` · `what's next` · `what can i do here` · `what can we do next` · `what's our next best course of action` · `what do you suggest` · `what would you recommend` · `any suggestions` · `what are our next moves` · `what's the plan` · `make me a plan` |

## Conversation

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **greeting**<br>chat | A friendly hello. The first one of a chat also names the time of day. | — | Not a game order. | `hi` · `hiya` · `hello` · `hey` · `yo` · `greetings` · `hello there` · `hey starbot` · `good morning` · `good afternoon` · `good evening` · `good night` |
| **call StarBot by name**<br>chat | Say StarBot's name first, or last after a comma, and the line is read without it. The ways speech recognition spells it count too, such as "Starbucks" or "Starbell". The name alone is a hello. | — | Not a game order. | `starbot, status` · `hey star bot status` · `starbucks, status` · `starbell, status` · `co-pilot, status` · `status, starbucks` |
| **spell a word out**<br>chat | Spelling a command letter by letter is read like saying it, since speech recognition often writes a short word that way. | — | Not a game order. | `p-o-r-t` · `d-o-c-k` |
| **correct the last try**<br>chat | "I said", "I meant" or "like I said" before a command repeats it. What follows "not" is dropped, so the mishearing is not taken for something to leave out. | — | Not a game order. | `I said port, not court` · `no I meant port` · `like I said, port` |
| **say a word twice**<br>chat | A command word said twice in a row is the command once. | — | Not a game order. | `port port` · `dock dock` |
| **a word that sounds like a command**<br>chat | A short word that is not a command but sounds like one that would run now ("court" for "port") is taken for that command. It always asks "Proceed?" first, and a read of the ship is answered at once. | — | Not a game order. | `court` · `poured` · `fort` |
| **introduction**<br>chat | What StarBot is and how it asks before it acts. | — | Not a game order. | `what can you do` · `what do you do` · `what can you help with` |
| **answer yes**<br>chat | Runs the order or plan StarBot just proposed with "Proceed?". (after `warp`) | — | Not a game order. | `yes` · `y` · `confirm` · `ok` · `okay` · `yep` · `yeah` · `sure` · `proceed` · `go ahead` · `do it` · `go` · `go for it` · `sounds good` · `make it so` · `engage` · `affirmative` |
| **answer no**<br>chat | Drops the order or plan StarBot just proposed. (after `warp`) | — | Not a game order. | `no` · `n` · `cancel` · `abort` · `nope` · `nevermind` · `never mind` · `stop` · `skip` · `not now` · `no thanks` |
| **stop asking to confirm**<br>chat | Turns the "Proceed?" prompt off for every order. The choice is kept between visits. | — | Not a game order. | `disable confirmation` · `turn off confirmations` · `stop asking me to confirm` · `auto confirm` |
| **ask to confirm again**<br>chat | Turns the "Proceed?" prompt back on. | — | Not a game order. | `enable confirmation` · `turn on confirmations` · `always confirm` |
| **are confirmations on**<br>chat | Says whether StarBot asks "Proceed?". | — | Not a game order. | `are confirmations on` · `confirmation status` |
| **two reads in one line**<br>chat | Answers each read in order. A line with two orders runs neither. | — | Not a game order. | `status and cargo` · `status then cargo` |
| **echo**<br>chat | Says your words back. | — | Not a game order. | `echo hello there` · `say hello there` · `repeat hello there` · `say again hello there` |
| **picture**<br>chat | Sends an emoji "picture". | — | Not a game order. | `give me a picture` · `make a picture of a cat` · `generate a picture` |
| **bad robot**<br>chat | A rude reply. | — | Not a game order. | `bad` · `bad robot` |

## Debug

| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |
| --- | --- | --- | --- | --- |
| **debug help**<br>`debug` | Says how debug lines work, and where to read more (debug help nouns, filters, stages, examples). | — | No. Runs at once. | `debug` · `dbg` · `debug help` |
| **debug list systems**<br>`debug` | Lists every system in the sector, revealed or not, one row each: id, name and key=value fields. Verbs: ls, list, show, dump, enumerate. | — | No. Runs at once. | `debug ls systems` · `dbg list nodes` · `debug show stars` · `debug enumerate systems` |
| **debug list lanes**<br>`debug` | Lists the lanes between systems. Also: bodies, planets, moons, elements, ports, contracts, probes, freighters, fleet, pirates, notes, loans, ledger, goals. | — | No. Runs at once. | `debug ls lanes` · `debug dump edges` · `debug list hyperlanes` |
| **debug list colonies**<br>`debug` | Lists the colonies, active or being built, with their system and profit share. | — | No. Runs at once. | `debug colonies` · `debug list colonies` · `debug which systems have colonies` |
| **debug list freighters**<br>`debug` | Lists every freighter, hacked or not, with the ids of the systems it is at or between. | — | No. Runs at once. | `debug freighters` · `debug list freighters` · `debug bots` |
| **debug find**<br>`debug` | Lists the bodies that hold an element, revealed or not. | — | No. Runs at once. | `debug find iron` · `debug where is Fe` · `debug locate iron` |
| **debug filter**<br>`debug` | Narrows a list: in <system>, within N hops of <system>, with <element>, a state word (scanned, unscanned, visited, pirated, hacked, docked, flying), where field>value, named <text>. | — | No. Runs at once. | `debug ls bodies in sol` · `dbg ls bodies at sol` · `debug list bodies where system=sol` |
| **debug count**<br>`debug` | Answers with just the count. | — | No. Runs at once. | `debug count systems` · `debug how many systems` · `debug ls systems then count` |
| **debug stages**<br>`debug` | Shapes a list with head or top N, tail or last N, sort, reverse, fields, grep. Join stages with then, a spaced >, or a pipe. | — | No. Runs at once. | `debug ls systems then head 2` · `debug ls systems top two` · `dbg list stars first 2` · `debug ls systems > head 2` |
| **debug cat**<br>`debug` | Shows every field of one record. | — | No. Runs at once. | `debug cat system sol` · `debug inspect system sol` |
| **debug spelling**<br>`debug` | A misspelt word in a read is fixed, and the reply says what it was taken to mean. | — | No. Runs at once. | `debug ls colnies` · `debug show colnies` |
| **debug page**<br>chat | Long results show 15 rows. While a result is open, bare more, prev and page N turn the pages. (after `debug ls elements`) | — | No. Runs at once. | `more` · `debug more` |
| **debug page back**<br>chat | Goes back to the first page of the open result. (after `debug ls elements`) | — | No. Runs at once. | `debug page 1` · `page 1` |
| **debug copy**<br>`debug` | Puts the whole result, not just the page on screen, on the clipboard under a header line. | — | No. Runs at once. | `debug ls systems then copy` · `debug ls systems > to clipboard` · `debug ls systems then copy buffer` |
| **debug note**<br>`debug` | Saves the whole result as a new in-game note under a header line. | — | No. Runs at once. | `debug ls systems then note` · `debug ls systems then note my systems` · `debug ls systems > to note` |
| **debug note open result**<br>chat | Saves the result that is open as a note. (after `debug ls lanes`) | — | No. Runs at once. | `debug note lanes` · `debug new note lanes` |
| **debug move**<br>`debug` | Puts the ship at any system, or in orbit of any planet or moon, revealed or not, at no cost. It marks the run as having used debug commands. Name a body alone, or with its system (debug move luna in sol). | — | No. Runs at once. | `debug move kepler-186` · `debug move to Kepler-186` · `debug teleport kepler-186` · `debug move player to kepler-186` |
| **debug list then move**<br>`debug` | Moves to the first row of a list: debug ls contracts top 1 then move. Say move dest for the destination of a contract or lane, or move N for row N. | — | No. Runs at once. | `debug ls systems named kepler then move` · `debug ls systems named kepler > move` |
| **debug move row**<br>chat | Moves to row N of the result that is open. (after `debug ls systems`) | — | No. Runs at once. | `debug move 2` · `debug move two` |
| **debug new colony**<br>`debug` | Founds a finished colony on any body at once, for free, at the lowest profit share (add 5% to choose one). With no body it uses the body the ship is in orbit of. Verbs: new, add, spawn, create, make. | — | No. Runs at once. | `debug new colony earth` · `debug add colony earth` · `dbg spawn colony earth 5%` |
| **debug new freighter**<br>`debug` | Adds a freighter that trades between two ports: neutral, or hacked so it can be taken over. It starts at the port where the ship is, or the one named after at, and trades with the nearest other port, or the one named after to. | — | No. Runs at once. | `debug new freighter` · `debug new freighter hacked` · `debug spawn freighter at sol to tesla` |
| **debug new probe**<br>`debug` | Adds probes to the hold: a count (up to 99) and a tier (mk1, mk2, mk3). Add a bearing too (N, NE, E, SE, S, SW, W, NW) to launch one in flight from the ship or from a named system. | — | No. Runs at once. | `debug new probe 3` · `debug new probe 2 mk2` · `dbg add drone` |
| **debug new pirate**<br>`debug` | Puts pirates on a lane, named by its id or its two ends. With no lane it picks the first calm lane out of where the ship is. | — | No. Runs at once. | `debug new pirate on e-sol-kepler` · `debug new pirate sol to kepler-186` · `debug spawn pirate e-sol-kepler` |
| **debug rm**<br>`debug` | Removes a colony, freighter, probe or pirated lane. It always asks first, and nothing changes until you confirm. | — | No. Runs at once. | `debug rm colony earth` · `debug remove colony earth` · `dbg delete earth` |
| **debug list then rm**<br>`debug` | Removes every row of a list after one question: debug ls colonies then rm. | — | No. Runs at once. | `debug ls colonies then rm` · `debug ls colonies > rm` |
| **debug set credits**<br>`debug` | Sets the credit balance. Plain numbers, 5k and 2m work. | — | No. Runs at once. | `debug set credits 5000` · `dbg set money 5k` · `debug set cash 1000` |
| **debug set energy**<br>`debug` | Sets the energy, up to the ship's maximum; max fills it. | — | No. Runs at once. | `debug set energy 10` · `debug set energy max` · `debug set fuel full` |
| **debug set bankruptcy**<br>`debug` | Sets the balance at which the run ends. A limit above the balance is refused, because it would end the run at once. | — | No. Runs at once. | `debug set bankruptcy -250` · `debug set debt limit -500` |
| **debug skip**<br>`debug` | Moves the game clock forward by that long (up to 7 days): mining, travel, freighters and colonies all advance. | — | No. Runs at once. | `debug skip 10m` · `debug wait an hour` · `dbg skip 1h30m` · `debug skip half an hour` |
| **debug path**<br>`debug` | Lists the cheapest chain of lanes between two systems, one row per lane with its length, energy, time and pirates, under a header with the totals. One place means from where the ship is. Join two with to, and or ->. | — | No. Runs at once. | `debug path tesla` · `debug path sol to tesla` · `dbg route to tesla` · `debug path sol -> tesla` |
| **debug neighbors**<br>`debug` | Lists the systems one lane away, nearest first, with the lane between them. With no system it uses the one the ship is in. | — | No. Runs at once. | `debug neighbors` · `debug neighbors kepler-186` · `debug adjacent to tesla` · `dbg neighbours of ghost` |
| **debug map**<br>`debug` | Prints an outline of the sector around a system, 2 hops by default and 8 at most, in plain indented words. Fog of war is ignored. | — | No. Runs at once. | `debug map` · `debug map tesla within 1 hop` · `debug chart 3` · `debug map kepler-186` |
| **debug check**<br>`debug` | Runs the integrity checks on lanes, discovery, colonies, freighters, probes and the ship's numbers. One row per check; where result=FAIL then cat shows every problem. | — | No. Runs at once. | `debug check` · `debug validate` · `dbg verify` |
| **debug reveal**<br>`debug` | Shows a system on the map without scanning it. With no system it uses the one the ship is in. The run is flagged because debug commands were used. | — | No. Runs at once. | `debug reveal ghost` · `debug uncover ghost` · `dbg unfog ghost` |
| **debug reveal scanned**<br>`debug` | Scans a system the way a real scan does, which also shows the systems next to it. Add all to scan every system. | — | No. Runs at once. | `debug reveal ghost scanned` · `debug reveal ghost scan` · `debug unfog all scanned` |
| **debug state**<br>`debug` | Peeks at any field of the live game state by its path, for example credits, colonies or universeEdges[0]. With no path it lists the top fields. A near spelling of a field is taken. | — | No. Runs at once. | `debug state credits` · `debug peek credits` · `dbg state credts` |
| **debug diff**<br>`debug` | Lists what the last chat command changed, one row per field with its before and after. It says so when no command has changed anything yet. | — | No. Runs at once. | `debug diff` · `debug changes` · `dbg diff` |
| **debug log**<br>`debug` | Lists the app's Debug log with the time and label of each line, opening on the newest page. Add voice, ui, starbot or other for one category. | — | No. Runs at once. | `debug log` · `debug logs` · `dbg log all` |
| **debug audit**<br>`debug` | Lists StarBot's own audit lines: how each line was understood and which action it ran. Equivalent to log starbot. | — | No. Runs at once. | `debug audit` · `debug log starbot` · `dbg audit` |
| **debug log actions**<br>`debug` | Lists the engine action log: each action the game ran, with its phase and a short payload. | — | No. Runs at once. | `debug log actions` · `debug log engine` · `dbg logs action` |
| **debug snapshot list**<br>`debug` | Lists the five snapshot slots and what each holds: seed, clock and credits. | — | No. Runs at once. | `debug snapshot` · `debug snapshots` · `dbg snap ls` |
| **debug snapshot save**<br>`debug` | Saves the whole run into a named slot at once. Saving over a name that exists asks first. | — | No. Runs at once. | `debug snapshot save fresh` · `debug snap new fresh` · `dbg snapshot make fresh` |
| **debug snapshot load**<br>`debug` | Restores a saved run after asking, replacing everything, including notes made since. A name can be shortened to its start. | — | No. Runs at once. | `debug snapshot load before` · `debug snapshot restore before` · `dbg snap open bef` |
| **debug snapshot rm**<br>`debug` | Deletes a snapshot slot after asking. | — | No. Runs at once. | `debug snapshot rm before` · `debug snapshot delete before` · `dbg snap remove before` |
| **debug seed**<br>`debug` | Shows the seed of this run. | — | No. Runs at once. | `debug seed` · `dbg seed` |
| **debug new run**<br>`debug` | Ends the run and starts a new one from a seed you choose, after asking. The same seed builds the same universe. | — | No. Runs at once. | `debug new run seed bug-4711` · `dbg new run with seed bug-4711` · `debug create run seed bug-4711` |
| **debug device**<br>`debug` | Prints the window and visual viewport sizes, safe-area insets, keyboard and install state, storage and service worker, language and browser. | — | No. Runs at once. | `debug device` · `debug viewport` · `dbg device` |
| **debug report**<br>`debug` | Bundles a paste-ready bug report: version, seed, phase, counts, device, the last actions, chat lines and Debug log lines. Add then copy. | — | No. Runs at once. | `debug report` · `dbg report` |

## Not understood yet

These look like commands, and some are listed as examples in the intent catalog, but StarBot does not
turn them into a command today. A test fails when one starts to work, so this list stays true.

- `job board`: a catalog alias for list contracts that is not parsed.
- `what jobs are available here`: a catalog example of "contracts of a system" that is not parsed.
- `select body Earth`: a catalog example of "orbit a body" that is not parsed.
- `when does mining finish`: no command reports when a running timer ends, so StarBot says it cannot answer.
- `when can i afford a probe`: a timing question about the future; StarBot only answers what the game already records.
- `when is contract 1 due`: a contract named by number is not read as a timing question; ask "when is my contract due".
- `tell me when we arrive`: an order to wait for something, which StarBot never accepts; ask "when will we arrive".

## Suggesting an addition

Send the phrase you would say, the screen you would say it on, and what you expect to happen.
A new command is added with the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`),
which also adds it to this list.
