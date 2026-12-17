# PyBotIDE and the in-game UI

PyBotIDE is a **separate static web page** for writing, checking and testing PyBot scripts on a desktop
[Owner, PB-070]. It shares code with the game only through `src/pybot` and the game reducer, and it ships in
its own bundle, so nothing about it can slow or break the mobile game.

## User stories (what the IDE must let a player do)

| ID     | As a player I want to...                                                                                                                                                             | So that...                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| IDE-1  | type a script with syntax colours, four-space indentation and visible errors                                                                                                         | I find mistakes before the game does                    |
| IDE-2  | press **Check** and see every problem with its line, a plain message, and a link to the language rule                                                                                | I learn the language as I go                            |
| IDE-3  | start from a **new seed** or from a **copy of my real save**                                                                                                                         | I can test against a game that looks like mine          |
| IDE-4  | press **Trial run** and see the command my script returns, what it would change, and the memory after the run                                                                        | I see the effect without playing                        |
| IDE-5  | **step** the game one run at a time and watch the state change                                                                                                                       | I can follow what the script does                       |
| IDE-6  | see **What the script sees** next to **Engine truth**                                                                                                                                | I know when fog of war is hiding something from my code |
| IDE-7  | keep a **library** of named scripts that survives browser restarts                                                                                                                   | My work is not lost                                     |
| IDE-8  | **export** a script to a file and **import** one by paste or file                                                                                                                    | I can move it to the game                               |
| IDE-9  | read faults with line, column, call stack, the memory keys and a **copy dump** button (source, call stack, memory, last 25 commands, seed and phase, at most 128 KB [Owner, PB-145]) | I can report or fix a bug quickly                       |
| IDE-10 | read the language reference and the API reference without leaving the page                                                                                                           | I do not need to know Python                            |

## Layout (desktop)

```text
+----------------------------------------------------------------------------------+
| PyBotIDE        [Library v] [New] [Import] [Export]     Seed: 1234  [New seed] [Fork save] |
+----------------------------+-----------------------------------------------------+
| Editor (CodeMirror 6)      | What the script sees      | Engine truth (labelled) |
|                            |  ship, system, market ... | full GameState, read-only|
|                            +-----------------------------------------------------+
|                            | Run controls: [Check] [Trial run] [Step] [Reset]    |
+----------------------------+-----------------------------------------------------+
| Problems (Check)           | Console and last command   | Memory (JSON viewer)   |
+----------------------------------------------------------------------------------+
```

Built from the project's elemental components (`ActionButton`, `StatusBadge`, `ModalSheet`, `Tabs`,
`ProgressMeter`, `InputControls`) so the IDE obeys the same design rules as the game; each new primitive gets
a Storybook story first (CLAUDE.md).

## Features in v1 [Owner, PB-073]

| Feature      | Behaviour                                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor       | CodeMirror 6 with Python highlighting, line numbers, current-line and bracket matching, Tab inserts four spaces, Shift-Tab dedents, pasted tabs convert to spaces, a toggle to show whitespace |
| Check        | Runs the real parser and Check pass as you type (debounced 300 ms) and shows squiggles and a Problems list                                                                                     |
| Trial run    | Runs `main()` once with commands stubbed. Shows the returned command, the planned engine action, whether it would be rejected, memory after, instructions used, and console output             |
| Step         | Applies the returned command to the forked game, advances the game clock to the next trigger (fingerprint change or heartbeat), and shows the new state and the run's counters                 |
| State viewer | Two panes. "What the script sees" is exactly the projection a run gets. "Engine truth" is the whole `GameState` and is labelled "scripts cannot see this" [Owner, PB-071]                      |
| Library      | Own IndexedDB store (`pybot-ide` database): scripts, last memory and the seed used per script                                                                                                  |
| Fork         | Start from a new seed, from an imported Export Save file, or (desktop only) from the game's save in the same origin if one exists. Reads are read-only and never write back [Proposed]         |
| Reference    | Language and API reference rendered from the same tables that `docs/pybot` uses, so they cannot drift                                                                                          |

Deferred to [ROADMAP.md](ROADMAP.md): step debugger with breakpoints, fast-forward to a condition, replay
from the action log, seed benchmark, script sharing.

### Why CodeMirror and not a plain text box

Python is picky about indentation: a block is whatever is indented the same, and mixing tabs and spaces
changes the meaning. A plain `<textarea>` cannot insert four spaces on Tab, show where the problems are, or
keep indentation when you press Enter. A `contenteditable` element is a way to let the browser edit rich
text, and it is unreliable for code (it changes whitespace and fights undo). CodeMirror 6 is a code-editor
library that solves these problems, and because the IDE is its own build it does not count against the game's
40 KB chunk limit [Owner, PB-072].

## Architecture

```mermaid
flowchart LR
  subgraph IDE["src/pybot-ide (own Vite build)"]
    ed["Editor + panels (React)"]
    lib["Library store (IndexedDB)"]
    fork["Fork loader"]
  end
  subgraph PY["src/pybot (pure)"]
    chk["Check"]
    run["Runner"]
  end
  red["src/game/gameReducer"]
  ed --> chk
  ed --> run
  run --> red
  fork --> red
  lib --- ed
```

- The IDE imports `src/pybot` for Check and the runner, and `src/game/gameReducer` for the game itself, so a
  Trial run uses the same code paths as the game.
- It never imports the PWA entry, hooks or `src/App`. The game never imports the IDE.
- The worker boundary: Check and runs execute in the page. A hostile script cannot hang them for more than the
  10,000-instruction budget, and the IDE adds a 250 ms UI watchdog on top.
- Persisted data uses a versioned schema with a migration test (as `src/lib/persistence` does).

## Deployment

The site must work on **GitHub Pages**, with a separate build and no change to the game bundle
[Owner, PB-070].

```mermaid
flowchart LR
  A["npm run build<br/>(game, unchanged)"] --> D["dist/"]
  B["npm run pybot-ide:build<br/>vite -c vite.pybot-ide.config.ts"] --> C["dist-pybot-ide/"]
  C -->|"copied by the deploy workflow"| E["dist/pybot-ide/"]
  D --> E
  E --> P["GitHub Pages:<br/>/space-exploration-pwa/pybot-ide/"]
```

| Item                 | Detail                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build                | `vite.pybot-ide.config.ts`, root `pybot-ide/`, `base: '/space-exploration-pwa/pybot-ide/'`, output `dist-pybot-ide/`. A soft budget of 400 KB gzipped, checked by `scripts/pybot/check-ide-budget.mjs` [Proposed]                                                                                                                                                                           |
| Scripts              | `pybot-ide:dev` (`vite --port 0`, per repository rule), `pybot-ide:build`, `pybot-ide:preview`                                                                                                                                                                                                                                                                                              |
| Workflow change      | `deploy-pages.yml` and `manual-deploy-pages.yml` gain one step, exactly like the Storybook copy: build the IDE and `cp -r dist-pybot-ide/. dist/pybot-ide/`. **Protected file** (`.github/workflows/**`), so it ships on a `guards/` branch                                                                                                                                                 |
| Service worker       | The game's service worker serves `index.html` for any in-scope navigation that is not denylisted, and only Storybook is. Without one more entry the IDE URL would show the game. `navigateFallbackDenylist` in `src/lib/pwaManifest.ts` gains `/pybot-ide/`, a one-line change on a `pybot-deploy/` branch [Proposed, PB-098]. This is the **only** mobile-side file touched before gate G2 |
| IDE offline          | None in v1: it is a desktop tool with the network available. A scoped service worker is a roadmap item                                                                                                                                                                                                                                                                                      |
| Proof it did no harm | The bundle-proof check (SAFETY.md) passes, and the game's own `check-bundle-budget` output is byte-identical before and after                                                                                                                                                                                                                                                               |
| Rollback             | Delete the copy step. The game is unaffected                                                                                                                                                                                                                                                                                                                                                |

The API reference site is a sibling deployment at `/space-exploration-pwa/pybot-docs/`, built with MkDocs from the same
typed stubs, with its own route and its own denylist entry. See [API-DOCS.md](API-DOCS.md#5-build-and-pages-deployment).

The earlier idea of serving the IDE from the game's own SPA through a URL mode was dropped by the owner in
favour of full separation.

## The in-game UI (Phase 8)

Built last, behind a feature flag that defaults to off [Draft, PB-067].

| Piece         | Behaviour                                                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comms sub-tab | Comms gets a peer sub-tab bar: StarBot, PyBot, Log. The PyBot view shows the active script name, status, library list, Activate/Deactivate, Test now, Reset memory (with a confirm sheet) and the PyBot console |
| Star Map pill | A small status pill (like AutoBot's): IDLE, RUNNING, PAUSED, FAULT with a one-tap Resume                                                                                                                        |
| Script entry  | Import by paste or file, never by network [Owner, PB-143]. A read-only source view with Check results. **No in-game editor in v1** unless OQ-14 decides to ship CodeMirror in the PWA [Proposed]                |
| Activate      | Runs Check, copies the source snapshot and the language version into the save, keeps memory unless Reset is pressed                                                                                             |
| Attribution   | End-game summary labels PyBot-earned results "Automated" [Owner, PB-008]                                                                                                                                        |
| StarBot       | Control and status commands only: `pybot status`, `activate <name>`, `deactivate`, `test`, `reset memory`, `list scripts`, `pybot log` [Owner, PB-066]                                                          |
| Accessibility | Every control is an elemental component with a role and label; the pill has text, not colour alone; a VoiceOver pass is part of the owner's G3 iPhone test                                                      |

## Out of scope

Running scripts on a server, sharing or downloading other players' scripts, and any network access from a
script.
