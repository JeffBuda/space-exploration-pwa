# Plans: "what should I do next?"

StarBot answers "what should I do next?" (also "what's our next best course of action", "what do you suggest", "any suggestions", "make me a plan") with a short **plan**: up to three steps that the solver's advice would take, one after another, with the ship time they cost. One "yes" runs the whole plan. Nothing moves before the yes, and with confirmations off StarBot still asks.

```
You:     what's our next best course of action?
StarBot: Here is a 3-step plan, about 1 minute of ship time:
         1. Mine Iron (Fe).
         2. Mine Carbon (C).
         3. Scan Tesla.
         Proceed?
You:     yes
StarBot: Done.
         1. Mined Iron (Fe).
         2. Mined Carbon (C).
         3. Scanned Tesla.
         Codex: 2 of 118 elements. About 1 minute of ship time passed.
```

## How a plan is made

1. The advisor (`getNextHint`, the same read-only advice the Next strip and the hint use) names the next phrase. The plan walks it on a **copy** of the game: the phrase goes through the normal parser and planner, and the real reducer applies the result. The advisor is then asked again on the state that step left.
2. Steps are grouped into **beats**. A beat ends when the ship gains something: a new element, a scanned world or system, an arrival. A plan keeps up to three beats (`MAX_PLAN_BEATS`) and stops sooner once it has spent two hours of ship time (`MAX_PLAN_SECONDS`) past its first beat.
3. The first beat may be only a move toward a gain (recharge, a minigame), so there is a plan whenever there is a runnable next move. Later beats must reach a gain.
4. When there is no runnable first move, or it is a spend (market, loans), the answer is the old read-only hint with "Try saying".

The code is `src/lib/copilotPlanWalk.ts` (the walk and the beats), `copilotPlanProposal.ts` (the plan and its question), `copilotPlanRun.ts` (running it) and `copilotPlanMilestones.ts` / `copilotPlanText.ts` (the words).

## What running it does

- The stored phrases are replayed one by one on the **live** state, each through the parser and planner again, so a step that went stale (Energy spent, the screen changed) is refused and ends the run. The reply then says "Stopped early" and why, and names what did happen.
- All the engine actions go out together: the ship time passes at once, the way `wait` does. Nothing here waits in real time.

## What a plan never does

- It holds only these orders: scan, scan frontier, orbit, land, takeoff, back, undock, warp, select, mine, wait, roll, acknowledge result. It never buys, sells, borrows, accepts or turns in a contract, or docks.
- It stops at pirates: no plan is offered while an ambush is on screen (the answer is "roll"), and a step never rolls through one.
- It names only what the player knows. A world's elements are named only once it is scanned ("Mine something new" before that), and a system only once it is charted ("a new system"). The report after the run may name what the run revealed.

## Approving by voice

"yes", "go ahead", "do it", "go", "sounds good", "engage" run the plan. "no", "cancel", "stop", "not now" drop it. The chat feed is a `role="log"`, so a screen reader reads each reply, including the numbered steps.

## Not done yet

- Spoken replies without a screen reader (text to speech). It needs an effect in a hook, which `scripts/guards/effect-baseline.json` budgets, and a check on a real phone.
- More than one plan to choose from ("one: mine here, two: scan the frontier").
- Selling cargo and taking a loan inside a plan.
- Real-time pacing: a plan that runs while the player is away. AutoPylot is the existing way to run unattended.
