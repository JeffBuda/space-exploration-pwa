# When StarBot asks "Proceed?"

StarBot asks "Proceed?" only before a bigger order. Everything else runs at once. The player can also turn the question off for every order.

## Runs at once, with no question

- Every read: status, where, cargo, energy, codex, goals, help, probes, "tell me about X", "what's here" and the rest. A read that saves a file (`download transcript`) also runs at once.
- `mine <element>`.
- Route planning: `select <system>`, `deselect` and `undo` (they undo each other).
- Flight steps that cost nothing and can be repeated: `scan`, `scan frontier`, `orbit <body>`, `wait`, `roll`.
- Docking: `port`, `market`, `undock`.
- `complete contract`, acknowledging a minigame result, and `clear chat`.

The list lives in `DIRECT_CHANGE_KINDS` in `src/lib/copilotActionPolicy.ts`. Every one of these still passes the planner first, so a blocked order is refused with its reason, never forced.

## Still asks "Proceed?"

`warp`, `abort`, `land`, `takeoff`, `back` (leave orbit), `leave`, `start`, `continue`, `buy`, `sell`, `buy probes`, `launch probe`, `play cargo snag`, `accept contract`, `clear route`, `save route`, `load route`, `new run`, `quit AutoPylot` (which asks even with confirmations switched off, like the HUD's OK / Cancel), and a compound line that holds one of these ("scan, then warp").

## A plan always asks, even with confirmations off

"What should I do next" (and "what do you suggest", "make me a plan" and the other ways of asking for the next move) answers with a short plan and ends with "Proceed?". Saying yes runs every step of the plan at once. This is the one question that proposes something to run, so the switch below never skips it: a plan has to be heard before it runs. See [PLANS.md](PLANS.md).

## The switch: "disable confirmation" / "enable confirmation"

- Phrases (`src/lib/copilotConfirmationMode.ts`): "disable confirmation(s)", "turn off confirmations", "stop asking me to confirm", "don't ask me to confirm", "no more confirmations", "auto-confirm", and the matching "enable confirmation", "turn on confirmations", "ask me before acting", "always confirm". "Are confirmations on?" reports the setting. A line counts only when it is nothing but the request, so `scan` or a question never flips it.
- With confirmations off, every order runs as soon as StarBot understands it. A blocked order is still refused. A read is still a read. A compound line runs straight away, because the session confirms the proposal it just made.
- A proposal that was already waiting when the switch was flipped stays waiting.
- The setting is `CopilotSession.confirmations` (default `true`). The pure session never reads or writes storage.

## Where the setting is saved

`src/lib/copilotPrefsStore.ts` keeps it in the chat's own IndexedDB database, `space_idle_copilot`, store `prefs`, key `confirmations`. It is never part of the game state, a save or a save export, so a new run or an imported save keeps it.

`src/hooks/useCopilotSession.ts` reads it on mount, saves it when a line changes it, and carries it across a new run (the history is cleared, the setting is not). Without IndexedDB (a private window) the setting lasts for the visit only.
