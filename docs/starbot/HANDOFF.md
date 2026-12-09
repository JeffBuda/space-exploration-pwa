# Handoff

This file tells a new AI agent or a new person how to start work. Each workstream has a stand-alone prompt in `handoff/`.

## Start procedure

1. Read `README.md`, `DECISIONS.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, and `PLAN.md`. If the task touches minigames, also read `docs/minigames/ARCHITECTURE_REVIEW.md`, sections 6 and 10.
2. Open `handoff/W<n>.md` for your workstream. Read its "Read first" list.
3. Check that each workstream in "Depends on" has status DONE in `PLAN.md`. Check the gates in "Order with the minigame program". If one is open, stop and tell the owner.
4. Create the branch named in `PLAN.md`. Start it from the branch of the workstream before it.
5. Change only the files in `owns`. If you need another file, stop and tell the owner.
6. Write tests first for pure logic.
7. Run the checklist below.
8. Update `REQUIREMENTS.md` and `PLAN.md` in the same PR.
9. Open a Draft PR against the previous branch. Follow the PR rules in `CLAUDE.md`.

## Checklist (from CLAUDE.md)

```bash
npm run lint
npm run typecheck
npm run knip
npm run knip:prod
npm run depcruise
npm run test:coverage
npm run diff-coverage
npm run format:check   # run last
```

Then invoke the `pr-audit-handoff` skill. After W2, also run `npm run guards`.

## Stop and ask the owner when

- A decision in `DECISIONS.md` blocks your task.
- You need a new dependency.
- You must change a visible screen (D-008).
- You must change a file outside `owns`.
- A test in the existing suite fails for a reason you do not understand.
- A task needs `playkit` or `starbot` to import `src/minigames` or `src/game` (D-041).
- You find a bug outside your workstream. Write it in the PR text. Do not fix it.

## Prompt template

Each `handoff/W<n>.md` starts with this front matter, then these sections.

```text
---
workstream: W<n>
branch: w<n>/<name>
depends_on: [W<m>]
owns:
  - <glob>
must_not_touch:
  - <glob>
---
Goal / Requirements / Read first / Steps / Done when / Stop and ask when
```

The ownership gate (GRD-020) reads `branch` and `owns`. `docs/starbot/**` is always allowed.

## Repo facts for a new agent

- Language: TypeScript, React 19, Vite, Vitest (`node` and `jsdom` projects), Playwright, Storybook.
- Engine: `src/engine/gameStateMachine*.ts`. The reducer is `gameReducer(state, action)`. There are 49 action types. The `HANDLERS` table maps a type to a handler.
- Intent ledger owed: StarBot W3 has not landed, so no intent ledger exists. When it does, add rows for `DEBUG_SET_MINIGAME_PARAM`, `DEBUG_RESET_MINIGAME_PARAMS` and `DEBUG_START_MINIGAME` (minigame PR C3), and `MINIGAME_ABORT` (minigame PR C4; C10 adds more). `DEBUG_START_MINIGAME` now takes `practice` (default true: starts from any phase, burns no attempt, applies no outcome, returns to the phase it started from) or `practice: false` (live, needs the game's start rule); the row must say so (minigame PR C10).
- Minigames: game content is in `src/minigames/<game>/` and the port in `src/engine/minigames/`; each game's UI is in its `ui/` folder. The reducer is built in `src/game/gameReducer.ts` (D-039).
- Branches: `wN/<name>` for StarBot and `mg/<id>-<slug>` for minigames. Each program has its own handoff folder and ownership gate.
- Seeded random: `createScopedRng`. Never use `Math.random` or `Date` in the engine.
- Layer rules: `.dependency-cruiser.cjs` and `eslint.config.js` (`boundaries/dependencies`, `boundaries/no-unknown-files`).
- `knip:prod` does not count unit tests as use. Delete dead code and its tests.
- `usePersistentGame` owns `Date` and IndexedDB access. It hydrates, resolves offline progression, and saves.
- Contracts have selectable lengths. Market prices are static per system.
- The game is clock-gated turn-based. A win needs about 1,060 actions.
- The install gate (`INSTALL_GATE`) still shows the chat and Game tabs.
- Do not add pixel snapshots. Assert geometry and ARIA.
- A Storybook story must exist before a new UI primitive is used in a screen.
- Draft PRs only. Never merge without the owner.
- Attribution lines for commits and PRs follow the harness reminder in the session.

## Autonomous runs

When the owner is away and has asked for no questions:

1. Do not ask. Do not merge. Do not add a dependency. Do not change a visible screen.
2. When a "Stop and ask" case happens, write it in `OPEN_QUESTIONS.md` with the date, the workstream, the options, and your default. Take the default only if it is easy to reverse. Otherwise skip that step and go on to the next workstream that does not depend on it.
3. Keep each PR small and stacked on the one before it. Open it as a Draft.
4. Before you start the next workstream, check that the previous PR passes the checklist.
5. Stop when a workstream is blocked by an open question, or when the work is done. Write the state in `PLAN.md`.

## Resume after a quota stop

Open `PLAN.md`. Find the first workstream that is not DONE. Read its branch and its last commit. Run `git log --oneline origin/main..HEAD`. Continue from the "Steps" list of its prompt. For the minigame program, open `docs/minigames/PLAN.md` after PR P1 adds it.
