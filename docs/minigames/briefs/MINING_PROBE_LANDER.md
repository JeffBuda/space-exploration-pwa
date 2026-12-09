---
id: MINING_PROBE_LANDER
archetype: GATE
trigger: BODY_LANDING
assistThreshold: 50
maxSteps: 7200
inputBudget: 2048
win: The probe lands, the ship is on the body and mining starts; the safe-landings count rises.
lose: The probe is lost, the ship stays in orbit and pays an energy cost (5 on a Safe body, 10 on an Unsafe one).
---

## Idea

The probe falls toward a body under gravity. The player fires three thrusters to steer onto a flat pad and touch down inside the speed limits.

## Input

Three thrusters (main, left, right), held or released from the keyboard or from touch pads. Only a change of the held set is logged, as one event of three integers, so a flight stays far inside the input budget.

## Win and lose

Touching a pad at or under the vertical and sideways speed limits lands the probe. A hard or drifting touchdown, uneven ground, leaving the telemetry range or running out of time crashes it. The course comes from the key and the body's kind and safety (the course facts of the run), so a retry gets a new course.

## Assist

The d100 alternative is offered from the first frame in the action dock, next to Abort Landing. A roll of 50 or more lands the probe. Abort loses the probe at the same cost as a crash.

## Accessibility statement

A briefing says what to do before the clock starts, and the flight does not begin until the player taps Start Landing. The thrusters have keyboard keys (W or the up arrow, A and D or the side arrows) and large touch pads. The telemetry (altitude, speeds, fuel) is text that updates about ten times a second. The d100 alternative skips the flight with a normal button. The finish is submitted at once and the outcome shows on the screen the ship returns to.

## Tuning

- `gravityPercent` (Gravity, %): default 100, minimum 25, maximum 300. Higher pulls the probe down harder.
- `safeSpeedPercent` (Safe touchdown speed, %): default 100, minimum 25, maximum 300. Higher allows a faster touchdown.
