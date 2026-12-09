# Minigame host

The generic shell that runs any game: briefing, run, outcome, assist dock, abort, and the log export. It imports the engine port, `components/elements`, `hooks` and the two game lists (`index.ts`, `ui.index.ts`), never a specific game slice. The code arrives in the B and C waves (`docs/minigames/ARCHITECTURE_REVIEW.md`, section 6.2).
