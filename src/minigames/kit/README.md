# Minigame kit

Pure integer building blocks shared by game sims: a seeded generator, fixed-point math, geometry and collision helpers. Nothing here imports React, the DOM, `lib`, the reducer or a game slice (depcruise rule `minigame-kit-closed`). Modules: `rng32` (seeded generator, state kept in the sim state), `fixed` (`roundDiv`, `mulDiv`, `isqrt`), `trig` (whole-degree sine and cosine in permille), `vec` and `collide`. A game imports a module by path, for example `@/minigames/kit/fixed`.
