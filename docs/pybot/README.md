# PyBot: in-game Python scripting and PyBotIDE

**Status:** design only. No PyBot code exists. This folder replaces the earlier single-file draft
("PyBot — In-Game Python Scripting Engine & Syntax Parlor Specification") and records the owner's
answers from the design session of 2026-12-16.

PyBot lets a player write a small Python program that plays the turn-based part of the game for
them, plus a separate desktop web page (PyBotIDE) to write, check and test those programs. It sits
beside the two existing automation agents:

| Agent   | What it is                                           | Where it lives today                                                                               |
| ------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| StarBot | Deterministic chat co-pilot                          | `src/playkit/`, `src/starbot/`, `src/lib/copilot*.ts`                                              |
| AutoBot | Charter-driven survey automation, no custom code     | `src/engine/autobot*.ts`, `src/engine/gameStateMachine.autobot.ts`, `src/hooks/autobotDriver.ts`   |
| PyBot   | Player-written Python that returns one command a run | nothing yet; proposed `src/pybot/` (pure), `src/pybot-ide/` (UI), later `src/hooks/pybotDriver.ts` |

## The six rules that shape everything

1. **Isolation.** The mobile game is never put at risk. PyBot is built, proven, unit-tested and
   deployed on desktop Chrome first. Hooking it into the mobile game is the **last** step, behind an
   off-by-default flag, and needs an explicit owner go decision. See [PLAN.md](PLAN.md) gates G1 to G3.
   A CI guard enforces it: a PR that changes PyBot code must be on a `pybot/` branch and may change
   nothing else, and any other branch may not touch PyBot code
   ([SAFETY.md](SAFETY.md#scope-guard)).
2. **Engine-first.** Scripts never touch `GameState`. A script reads a fog-safe projection and
   returns at most one command per run. The reducer applies it like any other action.
3. **Reject, never differ.** Every program PyBot accepts is valid Python 3.12 and gives the same result
   as CPython. Where PyBot cannot match (huge integers, unsupported syntax) it rejects the program or
   faults. It never computes a different answer.
4. **Parse wide, run narrow.** The grammar recognises more Python than the VM runs, so unsupported
   constructs get a plain-English message, not "syntax error". A typed allowlist says what runs.
5. **Fog of war is a gameplay rule.** Export Save already contains the whole universe, so fog is not a
   secrecy boundary. Scripts must still obey it, and the IDE may show engine truth in a labelled pane.

6. **Clean by construction.** PyBot code is a functional core with no effects and no unnecessary hooks.
   Effects, extra hooks, mutation, assertions and suppressions are ratcheted to zero, and every exception is
   approved by the owner one at a time ([QUALITY.md](QUALITY.md)).

## Reading order

| File                         | What it answers                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| [DECISIONS.md](DECISIONS.md) | Every decision with who made it, plus the question list and its status (none needs an answer today) |
| [REVIEW.md](REVIEW.md)       | Adversarial review of the original draft, with evidence from `main`                                 |
| [SPEC.md](SPEC.md)           | Architecture: layers, when a script runs, a run step by step, faults, state, arbitration            |
| [LANGUAGE.md](LANGUAGE.md)   | The Python dialect: grammar approach, v1 allowlist, semantics, budgets                              |
| [API.md](API.md)             | Commands (from the command registry), telemetry records, helper library, examples                   |
| [SAFETY.md](SAFETY.md)       | Threat model, Phase 0 reducer audit, sandbox limits, adversarial corpus                             |
| [QUALITY.md](QUALITY.md)     | The code quality guard: no effects, hook allowlist, functional rules, zero ratchets                 |
| [IDE.md](IDE.md)             | PyBotIDE, editor, deployment, and the final in-game UI                                              |
| [TESTING.md](TESTING.md)     | The no-manual-QA test pyramid, feature-to-test matrix, CPython oracle, CI wiring                    |
| [PLAN.md](PLAN.md)           | Phased stories with the Claude model and effort for each, test expectations, owner gates            |
| [ROADMAP.md](ROADMAP.md)     | Deferred ideas, including the IDE features you chose to postpone                                    |
| [API-DOCS.md](API-DOCS.md)   | The scripting API reference site: typed stubs, the contract check and the `/pybot-docs/` route      |
| [GATES.md](GATES.md)         | Owner gate status G1 to G3, read by the scope guard from the base branch                            |

## Phases at a glance

```mermaid
flowchart LR
  P0a["0a Reducer hardening<br/>(bug fix, now)"] --> P0b["0b Command registry"]
  P0b --> P0c["0c Scope guard + lint rules<br/>(guards/ and lint/ branches)"]
  P0c --> P1["1 Grammar, AST, Check"]
  P1 --> P2["2 VM, budgets, builtins"]
  P2 --> P3["3 Host: telemetry + commands"]
  P3 --> P4["4 Runner + headless sim"]
  P4 --> P5["5 Reference script wins seeds"]
  P5 --> G1{{"G1 owner: acceptance met"}}
  G1 --> P6["6 PyBotIDE static site"]
  P6 --> P7["7 Pages deploy"]
  P7 --> G2{{"G2 owner: go for mobile"}}
  G2 --> P8["8 Mobile integration<br/>(flag off)"]
  P8 --> G3{{"G3 iPhone test, owner enables"}}
  G3 --> P9["9 Programmable entities<br/>(future: NPCs, probes, mining)"]
```

Phase 0a (the reducer fix) is independent of PyBot and can land at any time. Phases 1 to 7 add code the
mobile game never imports. Phase 8 is the first phase that touches `GameState`, the save format and the
mobile UI. Phase 9 (future) reuses the same VM to program other game entities: enemy NPCs, space probes and
automated mining operations. S9-1 designs it before anything is built [PB-151].

## Provenance tags used in these files

- **[Owner]** the owner answered this in the design session.
- **[Draft]** locked in the original draft and kept.
- **[Delegated]** the owner said "your wisdom"; the author decided and explains why.
- **[Proposed]** the author's proposal. It was **not** put to the owner, so it needs a yes or no.
- **[Open]** unresolved; listed in [DECISIONS.md](DECISIONS.md#open-questions).

## Glossary

| Term                 | Plain meaning                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| Script               | The player's Python text. It defines `main()` and may define helper functions.                           |
| Run                  | One execution of the script from the top. It returns one command or `None`.                              |
| Command              | A value like `warp()` that names one game action. The host builds the real payload, never the script.    |
| Query                | A read-only helper such as `route_seconds(id)`, implemented natively so it costs little budget.          |
| Record               | A read-only object with dot access, such as `ship.energy`. Not a Python class.                           |
| Memory               | A JSON-only dictionary that survives between runs, saves and app restarts.                               |
| Fingerprint          | A summary of the decision-relevant game state. A change in it triggers a run.                            |
| Heartbeat            | A run every N game-seconds when nothing else triggered one. Default 10 s.                                |
| Fault                | A run that failed (error, budget, rejected command). The run rolls back and PyBot halts.                 |
| Check                | The static analysis shown in the editor and run on Activate. Replaces the draft's "spar".                |
| Trial run            | Running `main()` once with commands stubbed, never sending anything. IDE always; in game via "Test now". |
| Activate             | Make a library script the running PyBot program. Replaces the draft's "arm".                             |
| Library              | Named scripts in their own IndexedDB store; survives new runs.                                           |
| Snapshot             | The copy of a script saved inside a run's save when it is activated.                                     |
| Command registry     | One typed constant listing every game action, who may call it, and its Python binding.                   |
| d100 assist          | The existing accessibility roll that settles any arcade minigame. PyBot always uses it.                  |
| Golden corpus        | Python programs plus expected output produced once by real CPython 3.12 and committed.                   |
| Differential testing | Running the same random program in PyBot and CPython and comparing results.                              |
| Peggy                | A tool that turns a grammar file into a parser. Its output is committed; no runtime dependency.          |
| MT19937              | The random number algorithm CPython uses. PyBot copies it so `random` matches CPython bit for bit.       |
| Ladder               | The ordered list of Python features added after v1, each as one allowlist entry plus VM semantics.       |
| Syntax Parlor        | The user-facing name for the Check panel and its diagnostics.                                            |
