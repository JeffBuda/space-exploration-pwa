# Minigame host

The generic shell that runs any game. `MinigameHost` plays a game's sim at a fixed step, hands every finished log to a `MinigameLogSink` and submits it to the reducer at the finish (decision 6), which replays it and is the only judge. A game that sets `briefed` opens on `MinigameBriefing` and holds its clock until the player starts it. `AssistDock` is the dock under every game: the seeded d100 alternative, plus an abort where the game allows one. `createMinigameUi(view, dockText)` turns a game's `MinigameView` (sim, seeded config, controls, screen) into the `{ Container, Dock }` pair the shell mounts through `src/minigames/ui.index.ts`.

There is no outcome screen in the host: the reducer settles the run at the finish, so the outcome shows on the screen the ship returns to (the lost-landing notice in orbit, the Log row, the mining screen). The host imports the engine port, `components/elements`, `hooks` and its own types, never a specific game slice.
