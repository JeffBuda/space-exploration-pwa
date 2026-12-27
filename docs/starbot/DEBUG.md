# StarBot debug shell

A tester's text interface to the whole sector, typed into the Ship Co-Pilot chat. Every line opens with `debug` or `dbg`. It sees every system, lane, body, port, contract, probe, freighter and colony, whether or not the ship has revealed it. The ordinary StarBot commands are unchanged; the one-line reference of what StarBot understands is `docs/starbot/COMMANDS.md`.

The code is the pure module `src/lib/debugShell/`. It never changes the game itself: the chat step dispatches the engine actions it returns (`DEBUG_MOVE_PLAYER`, `ENTER_SPACEPORT`, `NOTE_CREATE`). `src/lib/debugShell/grammar.test.ts` and `src/lib/debugShell/session.test.ts` hold its tests, and `src/test/starbot/debugDoc.test.ts` parses every example in this page.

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

## Spelling

A read with a typo is fixed, and the reply says what it took the word to mean: `I took “colnies” to mean colonies.` A line that changes the game (`move`, `dock`, `note`) runs only when spelt exactly; a typo there is refused with `Did you mean “debug move kepler-186”?` so a mis-heard word never moves the ship.

## Not yet in this page

Creating and removing things (`new colony`, `rm`), `set` and `skip`, map tools (`path`, `neighbors`, `check`, `map`, `reveal`) and the playtest tools (`state`, `diff`, `snapshot`, `log`, `report`, `device`, `seed`) are planned follow-ups and are not part of this page's grammar yet.
