---
id: SIGNAL_JAMMER
archetype: INTERRUPT
trigger: LANE_AMBUSH
assistThreshold: 50
maxSteps: 600
inputBudget: 2048
win: The pirates are evaded and the ship resumes its hop; the evaded-pirates count rises.
lose: The pirates overpower the ship and the toll rules apply (PIRATE_LOSS).
---

## Idea

Pirates intercept the ship on a lane and broadcast a red carrier wave. The player has ten seconds to tune a frequency and a period to match it, within a tolerance.

## Input

Two sliders, frequency in tenths of a hertz and period in milliseconds. Each move is logged as one event holding the new pair of integers, applied at the next fixed step.

## Win and lose

Matching both within the tolerance (10 percent by default, a tunable parameter) jams the signal. When the ten seconds run out, or the player calls it off, the pirates win. Winning returns the ship to its hop and counts an evaded ambush; losing goes to the pirate loss screen.

## Assist

The d100 alternative is offered from the first frame in the action dock. A roll of 50 or more evades the pirates. A lost roll costs the same as losing the game.

## Accessibility statement

Both sliders are keyboard operable with step buttons beside them, and the d100 alternative is a normal button in the dock, so the game can be skipped without playing. The scope shows the target values as text ("Red: 3 Hz · 500 ms") and the lock state as badges; the countdown text updates a few times per second, not every frame. The animation is decorative and respects reduced motion.

## Tuning

- `tolerancePercent` (Lock tolerance, %): default 10, minimum 1, maximum 50. A higher value makes each axis easier to lock.
