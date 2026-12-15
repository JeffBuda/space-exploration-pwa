# Minigame host

The generic shell that runs any game. `MinigameHost` plays a game's sim at a fixed step, hands every finished log to a `MinigameLogSink` and submits it to the reducer at the finish (decision 6), which replays it and is the only judge.

Every run follows the standard three stages, owned by `MinigameStageShell` around the shared `Screen`:

- **Instructions** — normal chrome; the game's instruction descriptor rendered by `MinigameInstructions`; the CTA stack is the descriptor's own start verb (`startLabel`, e.g. Scanr's `Scan`; `Play` when absent) then Flip a Quark (the seeded d100 assist).
- **Playing** — the only chromeless stage (`chrome='none'`: no HUD, drawer, help bar or desktop deck, on phone and desktop), no dock and no exit; the sim's countdown always ends the run.
- **Results** — normal chrome again; `MinigameResults` reads the engine-held `pendingResult` and headlines the game's first `summarizeResult` line (win/lose styling kept; the humanized final mode when the game summarized nothing), then steps/time, the flip roll vs threshold, and the remaining summary lines; the single button — `Claim and continue` for a live win, `Continue` otherwise — dispatches `MINIGAME_ACKNOWLEDGE_RESULT`, and the engine applies the outcome exactly once.

Mounting `MinigameHost` starts the clock, so the stage shell keeps it unmounted through Instructions; the sandbox (`MinigameSandbox`) mounts it straight into play and keeps its own verdict UI. `AssistDock` remains the sandbox's dock only. `createMinigameUi(view, dockText)` turns a game's `MinigameView` (sim, seeded config, controls, screen, instructions descriptor, `summarizeResult`) into the `MinigameUi` the shell mounts through `src/minigames/ui.index.ts`; `lazyMinigameUi` loads a game's chunk on first use and suspends instruction resolution until it arrives.

Every game supplies a required instruction descriptor and a required `summarizeResult`; there is no un-migrated path. `registry.standard.test.tsx` locks the standard in over the whole registry: per game it resolves the instructions, summarizes a held win and a held loss in at most three lines, and mounts all three stages with the game's real UI. The host imports the engine port, `components/elements`, `hooks` and its own types, never a specific game slice.
