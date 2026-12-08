# Minigame transitions

Generated from each sim by `registry.test.ts`; run `UPDATE_DOCS=1 npx vitest run registry` after changing a sim.

## SIGNAL_JAMMER

```mermaid
stateDiagram-v2
  TUNING --> TUNING: step
  TUNING --> JAMMED: both axes locked
  TUNING --> TIMED_OUT: window closed
```

## MINING_PROBE_LANDER

```mermaid
stateDiagram-v2
  FLYING --> FLYING: step
  FLYING --> LANDED: soft touchdown on a pad
  FLYING --> CRASHED_IMPACT: touchdown too fast downward
  FLYING --> CRASHED_DRIFT: touchdown too fast sideways
  FLYING --> CRASHED_IMPACT_DRIFT: touchdown too fast both ways
  FLYING --> CRASHED_UNEVEN: touchdown off a pad
  FLYING --> CRASHED_OUT_OF_RANGE: left the landing zone
  FLYING --> TIMED_OUT: flight window closed
```
