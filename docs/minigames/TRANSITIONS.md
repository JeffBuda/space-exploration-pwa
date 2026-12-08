# Minigame transitions

Generated from each sim by `registry.test.ts`; run `UPDATE_DOCS=1 npx vitest run registry` after changing a sim.

## SIGNAL_JAMMER

```mermaid
stateDiagram-v2
  TUNING --> TUNING: step
  TUNING --> JAMMED: both axes locked
  TUNING --> TIMED_OUT: window closed
```
