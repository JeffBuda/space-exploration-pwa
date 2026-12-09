---
name: new-minigame
description: Add a new arcade minigame to the Space Exploration PWA. Use when asked to create, add or scaffold a minigame, or to turn a game idea into a registered, playable, contract-checked game.
---

# New minigame

A game is a pure integer state machine (the sim), a seeded config, an oracle that always wins, a def that binds them, and a small UI. The generator makes all of it, so the first commit already passes the contract.

## Steps

1. Read `docs/minigames/README.md` and the nearest exemplar: Signal Jammer (discrete input) or the Lander (held input).
2. Pick an id in UPPER_SNAKE_CASE with at least two words, for example `SOLAR_FLARE_DODGE`.
3. Run `npm run new:minigame -- <ID> "<Title>"`. It writes the slice under `src/minigames/<slug>/`, a story, a brief and a fixture, adds the game to the three lists, re-records `MINIGAME_GOLDEN_HASH`, regenerates `docs/minigames/TRANSITIONS.md` and adds the decision row.
4. Run `npm run minigames:check`. It must pass before you change anything.
5. Fill in `docs/minigames/briefs/<ID>.md` (idea, input, win and lose, assist, accessibility, tuning). The brief lint fails on an empty section.
6. Replace the starter rules one file at a time, keeping `minigames:check` green: types and constants, then the sim and its tests, then the oracle (`solve` in the def), then the UI. Use the kit in `src/minigames/kit/` for random numbers, fixed-point maths, trig, vectors and collision.
7. When a rule change alters a verdict, bump `simRevision` in the def, re-record the fixture with `RECORD_FIXTURE=<ID> npx vitest run src/minigames/fixtures.record.test.ts` and the golden hash with `UPDATE_GOLDEN=1 npx vitest run src/lib/minigameGolden.test.ts`, and add a decision row.
8. Wire the game to a trigger or a phase in a separate, design-reviewed change. The generator leaves `triggers` empty, so a new game cannot change the existing playthrough.
9. Run the full `CLAUDE.md` checklist and the `pr-audit-handoff` skill, and add a human playtest note to the PR.

## Rules the checks enforce

- No `Date`, `Math.random`, DOM, React or floating-point trig in a sim; integers only.
- The oracle wins every key, at the default and at the minimum and maximum of every parameter.
- The log fits the input budget, the sim ends by `maxSteps`, and a finished sim does not change.
- Every game has a Playable story, a brief, a UI entry, parameters and a fixture.
