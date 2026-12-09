# Minigame registry

Generated from the defs by `src/minigames/index.test.ts`; run `UPDATE_DOCS=1 npx vitest run src/minigames/index.test.ts` after changing a def or a parameter.

## SIGNAL_JAMMER

- Title: Pirate Ambush
- Archetype: INTERRUPT
- Triggers: LANE_AMBUSH
- Screen phase: MINIGAME
- Sim revision: 1
- Length: 600 steps
- Input budget: 2048 events of up to 2 integers
- d100 assist: succeeds at 50 or more

| Parameter | Label | Unit | Range | Default | Effect |
| --- | --- | --- | --- | ---: | --- |
| `tolerancePercent` | Lock tolerance | % | 1 to 50 | 10 | A higher value makes each axis easier to lock onto the carrier. |

## MINING_PROBE_LANDER

- Title: Mining Probe Lander
- Archetype: GATE
- Triggers: BODY_LANDING
- Screen phase: MINIGAME
- Sim revision: 1
- Length: 7200 steps
- Input budget: 2048 events of up to 3 integers
- d100 assist: succeeds at 50 or more

| Parameter | Label | Unit | Range | Default | Effect |
| --- | --- | --- | --- | ---: | --- |
| `gravityPercent` | Gravity | % of the body | 25 to 300 | 100 | A higher value pulls the probe down faster, so landings are harder. |
| `safeSpeedPercent` | Safe touchdown speed | % of the body | 25 to 300 | 100 | A higher value forgives a faster touchdown. |
