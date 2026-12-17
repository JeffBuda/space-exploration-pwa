# PyBot roadmap (deferred ideas)

Everything here was considered and deliberately postponed, by the owner or by the plan, so v1 stays small.
Each item says what unlocks it. Nothing here is committed work.

## IDE features the owner deferred [Owner, PB-073]

| Idea             | What it is                                                                                              | Unlocked by                  |
| ---------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Step debugger    | Breakpoints, step into and over, watch variables, a visible call stack                                  | v1 IDE done                  |
| Fast-forward     | "Run until credits exceed 1,000", "run until the next fault", with tick-invariance proofs for each skip | S4-3 harness                 |
| Replay           | Rebuild a run from the action log and scrub through it                                                  | Phase 4 action log           |
| Seed benchmark   | Run one script on fifty seeds and chart wins, time to win and faults                                    | S5-2 harness                 |
| Script sharing   | Export a signed bundle; a curated gallery                                                               | A decision on trust (PB-063) |
| IDE offline mode | A service worker scoped to `/pybot-ide/`                                                                | v1 IDE done                  |
| Mobile editor    | Edit scripts on the phone (CodeMirror 6 in the PWA is 98 KB gzipped against a 40 KB chunk limit)        | OQ-14 decision               |

## Language ladder

See [LANGUAGE.md](LANGUAGE.md#10-the-ladder-after-v1): keyword arguments and defaults, ternary, comprehensions,
f-strings, slicing, triple-quoted strings, hex/octal/binary numbers, lambda, `try/except` with `on_error`, `wake_in`, closures. Each step needs
its goldens, adversarial cases, fuzzer support and matrix row.

## Runtime and game ideas

| Idea                         | What it is                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `wake_in(seconds)`           | A timer the script can set. Example use: "check the market again in 90 seconds". The `wakeAt` slot is already reserved |
| Limp mode                    | On a fault in an idle game, switch to a built-in safe routine that stops expensive behaviour but keeps bills paid      |
| Script permissions and tiers | Capabilities (spend, loans, probes) unlocked by progression; every limit already lives in `PYBOT_LIMITS` [PB-007]      |
| Multiple scripts             | A primary script plus event handlers for specific phases                                                               |
| Telemetry history            | `history.credits(last=10)` for trend-following scripts, with a size cap                                                |
| Script contests              | A fixed seed and a leaderboard of score per instruction                                                                |
| Shared event hooks           | `on_arrival`, `on_discovery`, `on_ambush`                                                                              |
| Endless mode verbs           | `continue_endless()` after the win; not in v1 (PB-131)                                                                 |
| Skip cap                     | A per-hour limit on `skip_time` if uncapped skipping turns out to trivialise the game (PB-130)                         |
| PyBot minigames              | A minigame designed for scripts, where the script, not the d100 roll, is the player                                    |

## Programmable game entities (Phase 9)

The owner wants the game's other entities fully programmable in Python once the player's ship is [PB-151]. The plan
is Phase 9 in [PLAN.md](PLAN.md#phase-9-programmable-game-entities-future); the design contract is in
[SPEC.md](SPEC.md#10-future-programmable-entities-phase-9).

| Entity                    | What a program could do                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| Enemy NPCs (pirates)      | Choose lanes to patrol, when to ambush and what toll to ask, from game-authored programs |
| Space probes              | Run the player's survey rules: where to go, what to scan, when to retire                 |
| Automated mining outposts | Decide what to extract, how much to hold and when to sell                                |
| Later entities            | Traders, convoys and rival players, each as one class entry in the entity registry       |

## Documentation site

| Idea               | What it is                                                                                                                           | Unlocked by                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Zensical theme     | Move the API reference site from Material for MkDocs (maintenance mode) to Zensical, if it renders the mkdocstrings reference blocks | OQ-29 decision, then S7-4            |
| Versioned API docs | One docs build per `languageVersion`, so an old script keeps the page it was written against (the ladder only adds)                  | PB-146 and a second language version |
| Examples run in CI | Every `Example:` block runs through Check and the VM in a test, so the docs cannot show code that faults                             | S1-2 Check and S2-1 VM               |
| `.pyi` stubs       | Switch the stubs to `.pyi` only if mkdocstrings reads them reliably; the S3-5 spike decides                                          | S3-5 spike                           |

## Testing ideas

| Idea                             | What it is                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Evolutionary fuzz harness        | A long-running search for scripts that find reducer exploits or crash the VM; research-grade, not a repository test |
| Scheduled deep differential fuzz | A weekly workflow with `setup-python` 3.12 running the L4 fuzzer for 30 minutes                                     |
| Mutation score gate              | Turning Stryker advisory results into a required check, which the repository rules forbid today                     |
| Visual regression                | Rejected by repository rule (no pixel snapshots)                                                                    |
