# Minigames

How to add and change an arcade minigame. The design is in `ARCHITECTURE_REVIEW.md`. The program plan and status are in `PLAN.md`. Each PR has a prompt in `handoff/`.

Each game lives in `src/minigames/<game>/` (types, sim, def, tests); the generic port stays in `src/engine/minigames/`. Each game's UI lives in its `ui/` folder (containers, screens, painters, controls hooks, view helpers); `src/minigames/ui.index.ts` lists them, and the generic `useMinigameRunner` stays in `src/hooks`.

## What a minigame is

A pure state machine (`*.sim.ts`) driven by a seeded config and a log of inputs. The engine replays the log to judge the run, so the result never depends on the screen. The UI only records inputs and draws.

- No `Date`, `Math.random`, DOM, React or floating-point trigonometry in a sim.
- Integer state only. One global step of 60 Hz.
- Every game ships an exact oracle that wins every seed (decision 2).
- An assist is always on offer, from the first frame (section 9.3).

## How a game joins the turn-based game

The engine names a situation (a trigger), never a game. A def lists the triggers it answers (`triggers`) and its `archetype` (`INTERRUPT`, `GATE`, `ACTIVITY` or `MODIFIER`). The registry's `forTrigger(trigger, key)` returns the game for a trigger; when several games share one, the seeded key picks, the same way on every run. With no game for a trigger the engine plays on without one. `forPhase(phase)` finds the game that owns a screen, and the same registry call re-arms a game screen that has no run.

- Triggers today: `LANE_AMBUSH` (a pirate ambush on a hop) and `BODY_LANDING` (the end of a descent). A new trigger is an engine change with a design review.
- Aborting is one action, `MINIGAME_ABORT`; it loses the run on screen. `PIRATE_BREACH` and `ABORT_LANDING` stay as aliases.
- **The world clock always runs.** A tick keeps solar regeneration, contract aging and probe aging going while a game is on screen, so a 120-second flight ages every contract by 120 seconds. This is deliberate and is the same for every archetype until a game's brief says otherwise.

## Playing a game in Storybook

Every game gets two stories from its def, with no extra code (`sandboxStories(kind)` in `src/stories/03-Minigames/minigameSandboxStories.tsx`):

- **Playable**: the game on the real clock inside `MinigameSandbox` (no reducer, shell or save). The Controls panel has a seed and one slider per `ParamSpec`. A finished run is judged by the game's own `judge`, the one the reducer calls, and the verdict shows under the game.
- **Autoplay (oracle)**: the same run, with the oracle's log judged at once, so a regression in the oracle or the judge shows as a lost verdict.

The deployed Storybook serves each story alone and full screen, and Storybook sets args from the URL, so a phone with no Controls panel can still tune:

```text
iframe.html?id=03-minigames-signal-jammer--playable&viewMode=story&args=seed:alpha;tolerancePercent:25
iframe.html?id=03-minigames-mining-probe-lander--playable&viewMode=story&args=gravityPercent:150
```

The story ids are `03-minigames-<game>--playable` and `03-minigames-<game>--autoplay-oracle`. Parameter ids are the `ParamSpec.id` values; numbers are clamped to the spec's range. `tests/e2e/minigame-sandbox.spec.ts` plays each story to a verdict in Chromium and WebKit, and the Storybook audit runs axe over every `03-minigames` story.

## Golden path

1. **Brief.** Copy `briefs/_TEMPLATE.md` to `briefs/<ID>.md` and fill it in: archetype, trigger, assist threshold, step and input budgets, win and lose outcomes, the accessibility statement.
2. **Skeleton.** Run `npm run new:minigame -- <ID> "<Title>"`. It writes a working starter game (slice, tests, story, brief, fixture), adds it to the three lists, re-records the golden hash and adds the decision row, so steps 5 and 6 are done for you. The `new-minigame` skill walks an agent through the rest. Copy the nearest exemplar (below) for the real rules.
3. **Sim first.** Write the sim, its oracle and its tests. Run the contract suite.
4. **UI.** Add the view, controls and painter, then a Storybook story under `src/stories/03-Minigames/`.
5. **Register.** Add the game to the list in `src/minigames/index.ts` (`MINIGAME_DEFS`, the engine half; see Appendix B of the review for all touchpoints).
6. **Golden hash.** Re-record `MINIGAME_GOLDEN_HASH` in `src/lib/minigameGolden.ts` and add a row to `docs/starbot/DECISIONS.md`.
7. **Check.** Run `npm run minigames:check` in the loop, then the full checklist in `CLAUDE.md`. `npm run minigames:soak` plays the oracle over 1,000 keys and prints idle, random and oracle win rates; the nightly workflow runs it. A save keeps at most 256 attempt counters (the least recently played are dropped).
8. **Review.** Fill in the "New minigame" block of the PR template, including a human playtest note.

## Exemplars and anti-exemplars

| Copy this                                                                  | Not this                                                                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Signal Jammer for discrete input (taps against a wave)                     | The Lander's string-key course profile (`PROFILE_TAIL` and a regex): use typed params     |
| Lander for held input (thrusters over time)                                | A per-frame input log: log changes only, and stay inside `inputBudget`                    |
| `fixedStepLoop` and `useMinigameRunner` for timing                         | A `setInterval` or `requestAnimationFrame` in a component                                 |
| A pure view helper (`jammerView`, `landerView`) for what the painter draws | `Math.sin` or floats in a helper or binding: use integer math                             |
| `ActionButton` and the other elemental components                          | A raw `<button>` in a minigame screen                                                     |
| A new `GamePhase` only until the single `MINIGAME` phase lands (PR C5)     | Another silent phase list (`Set<GamePhase>`): the ratchet counts them                     |
| `Math.floor` credits, no cargo cap, `createScopedRng` for chance           | Editing `MINIGAME_GOLDEN_HASH` by hand to turn red green: it needs a decision row (PR A7) |

## Checklist

- [ ] Brief written and linked in the PR.
- [ ] Sim is deterministic: the contract suite passes, the oracle wins every sampled seed.
- [ ] The log fits `inputBudget` (after PR A5).
- [ ] UI is keyboard operable, honors `prefers-reduced-motion`, and has a text alternative that updates at a bounded rate.
- [ ] An assist is reachable from the first frame.
- [ ] Story, geometry test and e2e journey exist.
- [ ] Golden hash re-recorded with a decision row.
- [ ] `docs/minigames/TRANSITIONS.md` and `docs/minigames/REGISTRY.md` regenerated (`UPDATE_DOCS=1 npx vitest run src/minigames/index.test.ts`); the `Minigame Contract` CI job fails when either is stale.
- [ ] Full `CLAUDE.md` checklist passes.
