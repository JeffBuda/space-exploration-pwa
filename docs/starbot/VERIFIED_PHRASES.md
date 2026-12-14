# StarBot verified phrases

<!-- Generated from src/test/starbot/verifiedPhrases.ts. Do not edit by hand. -->
<!-- Regenerate: UPDATE_VERIFIED_PHRASES=1 npx vitest run src/test/starbot/verifiedPhrases.test.ts -->

Every phrase below is run through the real StarBot parser by a unit test
(`src/test/starbot/verifiedPhrases.test.ts`), and confirmation answers through the chat session,
so this list cannot drift from what StarBot does. These are the *variants* beyond the canonical
phrases in [COMMANDS.md](COMMANDS.md): misspellings, dictated forms, spoken numbers, polite
frames, questions, refusals and clarifications. `Result` is the command kind the phrase parses
to (or `no command` when it must refuse, clarify, or stay unanswered). Scenarios are the test
situations from `src/test/starbot/referenceStates.ts` (`base` is the hub of the test sector).

## Mistyped verbs

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `stauts` | base | `status` | Runs at once (read). | Transposed letters in status. |
| `crago` | base | `cargo` | Runs at once (read). | Transposition in cargo. |
| `cargoo` | base | `cargo` | — | Doubled letter in cargo. |
| `enrgy` | base | `energy` | — | Dropped vowel in energy. |
| `prbes` | base | `probes` | — | Dropped vowel in probes. |
| `helpp` | base | `help` | — | Doubled letter in help. |
| `cdex` | base | `codex` | — | Dropped vowel in codex. |
| `gaols` | base | `goals` | — | Transposition in goals. |
| `landd` | orbiting | `land` | Asks first. | Doubled letter in land; a mutating typo read asks first. |
| `descnd` | orbiting | `land` | — | Dropped vowel in descend (land alias). |
| `orbti earth` | base | `orbit` | Asks first. | Transposition in orbit, target intact. |
| `orbt earth` | base | `orbit` | — | Dropped vowel in orbit. |
| `scna the system` | unscanned | `scan` | — | Transposition in scan. |
| `scann` | unscanned | `scan` | — | Doubled letter in scan. |
| `dcok` | base | `port` | — | Transposition in dock. |
| `dockk` | base | `port` | — | Doubled letter in dock. |
| `undoo` | routed | `undo` | — | Doubled letter in undo. |
| `warpp` | routed | `warp` | Asks first. | Doubled letter in warp; still asks before warping. |
| `wairp` | routed | `warp` | — | Inserted letter in warp. |
| `abrot` | landing | `abort` | — | Transposition in abort. |
| `mien iron` | landed | `mine` | Asks first. | Transposition in mine; a direct change read through a typo asks first. |
| `minning iron` | landed | `mine` | — | Doubled letter in mining (mine alias). |
| `extrat iron` | landed | `mine` | — | Dropped letter in extract (mine alias). |
| `selll 2 iron` | market | `sell` | — | Doubled letter in sell, quantity intact. |
| `mrket` | base | `market` | — | Dropped vowel in market. |
| `exprot` | base | `export` | — | Transposition in export. |
| `tkae me to tesla` | base | `select` | — | Transposition inside the multi-word phrase "take me to". |
| `taek off` | landed | `takeoff` | — | Transposition inside "take off". |
| `claer route` | routed | `clear_route` | — | Transposition in clear, inside "clear route". |
| `selct kepler-186` | base | `select` | — | Dropped vowel in select. |
| `sleect tesla` | base | `select` | — | Transposition in select. |
| `orbit erath` | base | `orbit` | Asks first. | Typo in the target names a direct change: shown with its correction and confirmed first (US-CP-02). |

## Mistyped names and shorthand

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `select keplr-186` | base | `select` | — | Dropped vowel in a revealed system name. |
| `select kep` | base | `select` | — | Unique three-letter prefix of a revealed system. |
| `select kepler 186` | base | `select` | — | Space in place of the hyphen. |
| `select KEPLER186` | base | `select` | — | Uppercase with the hyphen dropped. |
| `select tesl` | base | `select` | — | Unique prefix of Tesla. |
| `go to Kepleer-186` | base | `select` | — | Doubled letter in a system name. |
| `take me to tessla` | base | `select` | — | Doubled letter in Tesla. |
| `tell me about tesal` | base | `info` | — | Transposed letters in the inspected system. |
| `mine iorn` | landed | `mine` | — | Transposition in the element name. |
| `mine caron` | landed | `mine` | — | Dropped letter in carbon. |
| `mine nitrgen` | landed | `mine` | — | Dropped vowel in nitrogen. |
| `mine FE` | landed | `mine` | — | Element symbol in uppercase (lowercase reads the same). |
| `buy 2 irno` | market | `buy` | — | Transposition in the traded element. |
| `orbit Eath` | base | `orbit` | — | Dropped letter in Earth. |
| `orbit Lunaa` | base | `orbit` | — | Doubled letter in Luna. |
| `orbit lun` | base | `orbit` | — | Unique prefix of Luna. |

## Dictation and spoken numbers

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `orbit, Hawking C – one` | hawking | `orbit` | — | iOS dictation: comma after the verb, en-dash, spoken "one" reassembles Hawking c-1. |
| `orbit hawking c 1` | hawking | `orbit` | — | Digit designator split into separate tokens. |
| `orbit, Earth` | base | `orbit` | — | Comma between verb and target is a delimiter, not a clause break. |
| `mine, iron` | landed | `mine` | — | Comma after the mine verb. |
| `buy one iron` | market | `buy` | — | Spoken quantity stays a quantity beside an element. |
| `buy three iron` | market | `buy` | — | Spoken quantity three. |
| `sell two iron` | market | `sell` | — | Spoken quantity in a sale. |
| `buy two recon probes` | market | `buy_probe` | — | Spoken quantity with a probe tier. |
| `wait two hundred seconds` | base | `wait` | — | Spoken composite number for a duration. |
| `wait three minutes` | drained | `wait` | — | Spoken quantity with a minute unit. |
| `wait five minutes` | drained | `wait` | — | Spoken quantity five. |

## Polite frames, case and noise

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `STATUS!!!` | base | `status` | — | Uppercase with trailing punctuation. |
| `Please scan.` | unscanned | `scan` | — | Polite please in front of a command. |
| `just scan` | unscanned | `scan` | — | "just" is filler and dropped. |
| `I want to mine iron` | landed | `mine` | — | "I want to" frame stripped. |
| `Hey there! Could you please select the Kepler-186 system for me? Thanks!` | base | `select` | — | Greeting, polite frame, article and sign-off around one command. |
| `thanks, cargo` | base | `cargo` | — | Sign-off before the command. |

## Questions and advice

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `what should i di next` | base | `advice` | Runs at once (read). | One-letter typo in "do", anchored by four exact template words. |
| `What should I di next?` | base | `advice` | — | Same typo with case and a question mark. |
| `what should i di now` | base | `advice` | — | "now" variant of the typo'd advice ask. |
| `what do i di next` | base | `advice` | — | "what do i" variant of the typo'd advice ask. |
| `what should i di to mine` | base | `howto` | — | Typo'd advice ask keeps its topic: mining guidance, not the next move. |
| `whats next` | base | `advice` | — | Apostrophe dropped from "what's next". |
| `status?` | base | `status` | — | A question about a read-only command is answered, not refused. |
| `cargo?` | base | `cargo` | — | Question form of a read-only command. |
| `Do I have enough credits to buy probes?` | base | `probes` | — | A question containing a buy verb stays a read-only probe report. |

## Refusals and clarifications

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `don't scan` | unscanned | no command | — | Negated scan must never run. |
| `don't landd` | orbiting | no command | — | A typo'd verb cannot bypass a negation. |
| `should i landd?` | orbiting | no command | — | A typo'd verb cannot turn a question into an order. |
| `Can I scan?` | base | no command | — | Ability question about a mutating command is refused, not run. |
| `stop mining iron` | landed | no command | — | A cessation lead-in refuses the mining order instead of starting it (US-CP-02): no command at all, and the session answers with its negation refusal. |
| `avoid landing` | orbiting | no command | — | An avoidance lead-in refuses the landing order (US-CP-02). |
| `never mine iron` | landed | no command | — | "never" negates the order. |
| `Maybe we should scan` | unscanned | no command | — | A suggestion never runs an order. |
| `If we scan, what happens?` | base | no command | — | A conditional never runs. |
| `undok` | base | no command | — | Typo tied between undo and undock: ask, never guess. |
| `select Ghost` | base | no command | — | Unrevealed systems stay hidden (fog of war). |
| `tell me about Ghost` | base | no command | — | An unrevealed system cannot be inspected. |
| `bye 3 iron` | market | no command | — | Three-letter typo is under the fuzzy budget: no command. |
| `sel tesla` | base | no command | — | "sel" is under the fuzzy budget (and shadowed by Selenium): no command. |
| `prt` | base | no command | — | Three-letter typo of port: no command. |
| `there` | base | no command | — | "there" never fuzzy-reads for "where". |
| `xyzzy frobnicate` | base | no command | — | Gibberish produces no command. |
| `hello there, nice weather` | base | no command | — | Small talk with no verb produces no command. |
| `status lol` | base | no command | — | Trailing unknown word on a subjectless command is a wrong-target attempt (US-CP-05), not chatter: refused instead of silently dropped. |

## Confirmation answers

| Phrase | Scenario | Result | Confirms? | Edge case it pins down |
| --- | --- | --- | --- | --- |
| `yes` | routed | session: confirmed | — | Confirms the pending warp. |
| `no` | routed | session: cancelled | — | Drops the pending warp without running it. |
| `yep` | landed | session: confirmed | — | Confirms a typo-read mining order held for confirmation. |
| `blah` | routed | session: pending | — | An unrelated reply leaves the proposal pending. |

## Suggesting an addition

Add the phrase to `src/test/starbot/verifiedPhrases.ts` with the command it should produce and
the screen it should work on, then regenerate this file. A genuinely new command is added with
the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`), which also adds
it to [COMMANDS.md](COMMANDS.md).
