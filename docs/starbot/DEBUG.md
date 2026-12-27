# StarBot debug shell

A tester's text interface to the whole sector, typed into the Ship Co-Pilot chat. Every line opens with `debug` or `dbg`. It sees every system, lane, body, port, contract, probe, freighter and colony, whether or not the ship has revealed it. The ordinary StarBot commands are unchanged; the one-line reference of what StarBot understands is `docs/starbot/COMMANDS.md`.

The code is the pure module `src/lib/debugShell/`. It never changes the game itself: the chat step dispatches the engine actions it returns (`DEBUG_MOVE_PLAYER`, `ENTER_SPACEPORT`, `NOTE_CREATE`, `DEBUG_SPAWN`, `DEBUG_REMOVE`, `REMOVE_COLONY`, `DEBUG_SET_CREDITS`, `DEBUG_SET_ENERGY`, `DEBUG_SET_BANKRUPTCY_LIMIT`, `DEBUG_SKIP_TIME`). Every new action is checked again by the reducer, which ignores anything it cannot place. `src/lib/debugShell/grammar.test.ts`, `session.test.ts` and `writes.test.ts` hold its tests, and `src/test/starbot/debugDoc.test.ts` parses every example in this page.

## A line is a source and some stages

```text
debug <source> [filters] [then <stage> ...]
```

- **Source:** `ls`, `list`, `show`, `dump` or `enumerate` a thing; `find` an element; `cat <thing> <id>`; `count <things>`; or `move <place>`.
- **Things:** systems, lanes, bodies (also planets, moons), elements, ports, colonies, contracts, probes, freighters, fleet (probes and freighters together), pirates, notes, loans, ledger, goals. Singular, plural and the common synonyms (nodes, stars, edges, hyperlanes, markets, bots, jobs, achievements) all work. `debug help nouns` shows the fields each thing has.
- **Stages** join with `|`, `then` or a spaced `>`. Numbers can be digits or spoken (`top five`).

Each row is one line: `id · name · key=value key=value`. The id comes first, so it can be copied into `debug move <id>`.

## Listing and finding

```text
debug ls systems
debug list planets
dbg ls pirated lanes
debug ls bodies in sol
debug ls systems within 2 hops of sol
debug ls bodies with gold
debug ls systems unscanned
debug ls lanes where ly>5
debug ls contracts from sol sort pay desc
debug find iron
debug where is Au
debug count colonies
debug how many bodies
debug cat system sol
debug cat colony earth
```

Filters go after the thing and combine: a place (`in`, `at`, `from`, `to`, `within N hops of`), an element (`with iron`), a state word (`scanned`, `unscanned`, `revealed`, `hidden`, `visited`, `pirated`, `hacked`, `docked`, `flying`, `active`, `building`, `listed`), a comparison (`where pay>500`, `where hops<=3`, `where name~kepler`) or text (`named kep`, `grep gold`). A filter the shell does not know is refused by name, never ignored.

## Shaping a result

```text
debug ls systems then head 5
debug ls systems top 3
debug ls systems last 2
debug ls lanes sort ly desc then head 5
debug ls systems then reverse then head 1
debug ls systems top 4 then fields port bodies
debug ls bodies grep gold then count
debug ls systems | head 3 | fields port
debug ls systems > head 3
```

`head`, `top` and `first` are the same stage; so are `tail`, `last` and `bottom`.

## Paging

Results show 15 rows with a footer such as `Rows 16 to 30 of 54. Say "more" for the next page.` The whole result is kept in the chat, not in the game save. While a result is open, `more`, `prev` and `page 2` work on their own; with no result open they are ordinary chat.

```text
debug more
debug prev
debug page 3
```

## Exporting

Both stages export the whole result, not only the page on screen, under a header line that records the typed line, the seed, the time and the row count.

```text
debug ls pirated lanes then note pirates
debug ls systems then copy
debug ls systems > to clipboard
debug ls ports then to note port list
```

`note [title]` makes an in-game note; `copy` puts the text on the clipboard (the iOS paste buffer) when the chat is tapped. A bare `debug note my title` saves the result that is already open. `debug cat note 3` prints the text of a note.

## Travelling to what you listed

Every row has a place. A system, port, probe or freighter row is where it is; a body row is its orbit; a contract row is its origin port, and `dest` is its destination.

```text
debug ls contracts from sol top 1 then move
debug ls contracts from sol top 1 then move dest
debug ls contracts sort pay desc top 1 then move then dock
debug ls systems then move 3
debug move kepler-186
debug move luna in sol
debug teleport tesla
debug dock
```

`move` and `dock` change the game and mark the run as having used debug commands. `dock` enters the port of the system the ship is at and pays its docking fee.

## Making things

`new` (also `add`, `spawn`, `create`, `make`) puts a piece in the game at once. Nothing is charged, nothing is rolled, and nothing new is saved: the result is an ordinary colony, freighter, probe or pirated lane, so a save made afterwards loads as usual. The first change marks the run as having used debug commands, and the reply says so once.

```text
debug new colony earth
debug new colony earth 5%
debug add colony earth in sol
debug new freighter
debug new freighter hacked
debug spawn freighter at sol to kepler-186
debug new probe 3
debug new probe 2 mk2
debug new probe at sol NE
debug new pirate on e-sol-kepler
debug new pirate sol to kepler-186
debug new pirate
```

- **Colony:** a finished colony on any body, at the lowest profit share unless you add `5%` (1 to 25). With no body it uses the body the ship is in orbit of.
- **Freighter:** trades between two ports. It starts at the port where the ship is, or the one after `at`, and trades with the nearest other port, or the one after `to`. Add `hacked` to make one the player can take over; without it the freighter is neutral. The ids start with `dbg-`.
- **Probe:** a count and a tier (`mk1`, `mk2`, `mk3`) add probes to the hold. A bearing (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`) launches one in flight instead, from the ship or from the system after `at`.
- **Pirate:** puts pirates on a lane, named by its id or its two ends. With no lane it picks the first calm lane out of where the ship is.
- **Contracts** are not made, so a run stays reproducible from its seed. Find one and travel to it with `debug ls contracts top 1 then move`.

After a `new`, the piece is the open result, so `debug new freighter then note` or `... then move` carries on from it.

## Removing things

`rm` (also `remove`, `delete`, `del`, `kill`, `drop`) always asks first. The reply names what would go and waits for Confirm or Cancel; nothing changes until you confirm, and a request that went stale while it waited is refused.

```text
debug rm colony earth
debug remove colony earth
debug rm freighter debug
debug rm pirate e-sol-kepler
debug ls colonies then rm
debug ls freighters named debug then rm
```

A list followed by `then rm` removes every row after one question. `rm` has to be the last step of a line and the only one that changes anything; colonies, freighters, probes and pirated lanes can be removed. Removing a pirate leaves the lane.

## Setting numbers and skipping time

```text
debug set credits 5000
debug set credits 5k
debug set energy 10
debug set energy max
debug set bankruptcy -250
debug skip 10m
debug skip 2 hours
debug skip 1h30m
debug wait an hour
debug skip half an hour
```

`set` changes the credit balance, the energy (up to the ship's maximum) or the balance at which the run ends. A bankruptcy limit above the balance is refused, because it would end the run at once. `skip` moves the game clock forward as if that long had passed, one ordinary day-long tick at a time, so mining, travel, freighters, probes and colonies all advance. The most one line can skip is 7 days.

## Map tools

These see every system and lane, revealed or not, and answer in the same rows as any list, so `then head`, `then move`, `then note` and `then copy` all work on them.

```text
debug path sol to kepler-186
debug path kepler-186
debug route sol -> tesla then move 2
debug neighbors
debug neighbors kepler-186
debug adjacent to tesla
debug map
debug map tesla within 1 hop
debug map sol within 3 hops then copy
debug chart 3
debug check
debug check then where result=FAIL then cat
debug validate
```

- **`path`** (also `route`) finds the cheapest chain of lanes between two systems and lists one row per lane, with its length, energy, time, whether it has pirates and whether the player's map shows it. The header adds up the hops, light years, energy and time. Name one place and the path starts where the ship is. Join two places with `to`, `and` or `->`. `then move N` goes to the end of leg N.
- **`neighbors`** (also `neighbours`, `adjacent`, `adj`) lists the systems one lane away, nearest first, with the lane between. With no system it uses the one the ship is in.
- **`map`** (also `chart`) prints an outline of the sector around a system, 2 hops by default and 8 at most, one system per line and indented by how far it is. Each line says how far the system is from the one it hangs off, and whether it has a port, is hidden or has pirates on the lane. It uses plain words and no drawing characters, so a screen reader reads it cleanly. `then move N` goes to line N.
- **`check`** (also `validate`, `verify`) runs every integrity check on the lanes, what has been discovered, colonies, freighters, probes and the ship's numbers, and lists one row per check with `result=pass` or `result=FAIL`. `then where result=FAIL then cat` shows only the failures with every problem (the first 50 of each), and `then copy` or `then note` saves them.

A system can be named by id, by name, or by a body in it. A misspelt system in these reads is fixed, with a note, like any other read.

## Revealing the map

`reveal` (also `uncover`, `unfog`) changes what the player's map shows, so it marks the run as having used debug commands and runs only when spelt exactly.

```text
debug reveal ghost
debug reveal ghost scanned
debug unfog all
debug reveal all scanned
```

With no system it uses the one the ship is in. `scanned` scans the system the way a real scan does, which also shows the systems next to it and charts their lanes. `all` covers every system that is not yet in that state. A line that would change nothing says so and changes nothing.

## Spelling

A read with a typo is fixed, and the reply says what it took the word to mean: `I took “colnies” to mean colonies.` A line that changes the game (`move`, `dock`, `note`, `new`, `rm`, `set`, `skip`, `reveal`, `snapshot`) runs only when spelt exactly; a typo there is refused with `Did you mean “debug move kepler-186”?` so a mis-heard word never moves the ship, spends anything or removes anything. A place named with a typo in a write is refused the same way.

## Looking at the state and what changed

```text
debug state
debug state credits
debug state colonies
debug state universeEdges[0]
debug state universeNodes.sol
debug peek credits then copy
debug diff
debug changes then note
```

- **`state`** (also `peek`) shows any part of the live game state by its path. With no path it lists the top-level fields. A path is field names joined with dots, and a list item is `name[0]` or `name 0`; a negative number counts from the end. A near spelling of a field is taken, with a note. A path that does not exist says which fields do.
- **`diff`** (also `changes`) lists what the last chat command changed in the game: one row per field, with its `before` and `after`. It covers any command that dispatched an action, not only debug ones, so "what did that do?" has an answer.

## The logs

```text
debug log
debug log voice
debug logs ui
debug log actions
debug log engine then grep depart
debug audit
debug audit then tail 5
```

- **`log`** lists the app's Debug log (the same lines as the Debug tab) with the time and label of each. `voice`, `ui`, `starbot` and `other` keep one category. It opens on the newest page, so `prev` walks back in time.
- **`audit`** is `log starbot`: StarBot's own audit lines, which say how each line was understood and which action it ran.
- **`log actions`** (also `engine`) lists the game's action log: each action the engine ran, with its phase and a short payload. Ticks are not logged.

All of these take the usual stages: `grep`, `head`, `tail`, `where`, `then note` and `then copy`.

## Snapshots

A snapshot is a copy of the whole run, kept in the browser beside the save. There are 5 slots.

```text
debug snapshot
debug snapshot save before-spawn
debug snapshot load before-spawn
debug snapshot restore before
debug snapshot rm before-spawn
debug snap ls
```

- **`save`** writes the run into a slot at once. Saving over an existing name asks first. A name is letters, digits, `-` or `_`, up to 24.
- **`load`** (also `restore`, `open`, `revert`) always asks first, because it replaces everything in the run with the saved one, including notes made after the save. Use `then copy` on a note's text first if it matters. A name can be shortened to the start of it when that is unique.
- **`rm`** (also `remove`, `delete`) always asks first.
- With nothing after `snapshot` it lists the slots.

A restore uses the same path as importing a save, so the chat starts over if the restored run has a different seed. The clock of a restored run starts at the moment of the restore: the time since the save is not replayed as offline progress.

## Seeds and new runs

```text
debug seed
debug new run seed bug-4711
debug new run with seed Bug-4711
```

`seed` shows the seed of the current run and what it holds. `new run seed X` always asks first, then ends the current run and starts a new one from that seed, which marks the run as using debug commands. The same seed always builds the same universe, so a bug found on a seed can be reproduced by anyone. A seed is one word of up to 64 characters, and its case is kept.

## Phone checks and bug reports

```text
debug device
debug viewport
debug report
debug report then copy
debug report then note bug-report
```

- **`device`** (also `viewport`) prints what a layout or keyboard bug needs: the window and visual viewport sizes, the screen, the safe-area insets, whether the keyboard is open, whether the page runs as an installed app or in a browser tab, whether storage is persisted and a service worker controls the page, the language and time zone and the browser agent.
- **`report`** bundles a paste-ready bug report: the app version, seed, phase and place, the counts of what the player owns, the device lines, the last 20 actions, the last 12 chat lines and the last 20 Debug log lines. Add `then copy` to put it on the clipboard or `then note` to keep it in the game.

These read the app around the chat, so they are available only in the app, not in a headless run.
