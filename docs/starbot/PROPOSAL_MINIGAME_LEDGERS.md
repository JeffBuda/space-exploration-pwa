# Proposal: per-game golden hashes and decision ledgers

**Status: owner decision, not implemented.** This proposal changes no check, no file format and no value. `DECISIONS.md` keeps its format, and `MINIGAME_GOLDEN_HASH` stays a single global constant.

## The problem left after the registry change

The registry lines are generated, and decision IDs come from `origin/main`. Two shared spots still cost a merge:

- `MINIGAME_GOLDEN_HASH` in `src/lib/minigameGolden.ts` folds every game's verdicts and the registry order into one value. Every game PR changes that line. A merge with main needs `npm run minigames:sync` to recompute it.
- `docs/starbot/DECISIONS.md` takes one new row per game PR. Parallel PRs append at the same end, so they still meet at one place.

Both are handled today by a rerun, not by a design. This proposal asks whether to remove the shared spot.

## Option A: a golden hash per game

- Each slice gets a `golden.ts` that exports the hash of its own probe set. The slice owns the file, so the scope guard already allows it.
- `src/game/minigameGolden.ts` and `tests/e2e/determinism.spec.ts` compare the per-game values. The global constant becomes a fold of the per-game values, or goes away.

```text
per game:  golden.ts  = hash(digest(binding) for the 40 probe keys)
global:    fold(sorted IDs, per-game hashes)   (or no global value)
```

- **Gain:** a game's verdict change touches only that game's slice.
- **Cost:** the global value no longer pins the registry order by itself. Any order rule has to be stated.

## Option B: a decision ledger per game

- Each game keeps its rows in `docs/starbot/decisions/minigames/<slug>.md`, in the same table format. `DECISIONS.md` keeps the cross-cutting rows.
- IDs need one rule. The simplest keeps the global `D-NNN` and takes the next number from `origin/main`, as the registry sync already does. A per-game prefix, such as `MG-<SLUG>-NNN`, avoids every counter.
- **Gain:** a game PR never touches a shared file for its rows.
- **Cost:** a second place to read. `scripts/guards/goldenGuard.mjs` and the scope guard read `DECISIONS.md` today and would read the ledgers too.

## Recommendation

Choose A first. The hash is the only shared line that a game PR must change, so A removes the one remaining conflict that needs a rerun. Choose B only if the global `D-NNN` counter causes trouble after A.

## Questions for the owner

1. Keep one aggregate hash for the whole build, or accept per-game hashes only?
2. Which ID scheme for game rows: the global `D-NNN` in per-game files, or a per-game prefix?
3. Do the per-game files live in the slices (`golden.ts`), as Option A says, or in a separate golden folder?
