# Minigame host

The generic shell that runs any game. `MinigameHost` plays a game's sim at a fixed step, hands every finished log to a `MinigameLogSink` and submits it to the reducer, which replays it and is the only judge. `AssistDock` is the dock under every game: the seeded d100 alternative, plus an abort where the game allows one. `createMinigameUi(view, dockText)` turns a game's `MinigameView` (sim, seeded config, controls, screen) into the `{ Container, Dock }` pair the shell mounts through `src/minigames/ui.index.ts`.

The host imports the engine port, `components/elements`, `hooks` and its own types, never a specific game slice. The briefing, outcome and export parts arrive in later waves (`docs/minigames/ARCHITECTURE_REVIEW.md`, section 6.2).
