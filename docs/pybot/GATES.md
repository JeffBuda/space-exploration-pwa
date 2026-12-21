# PyBot gates

The scope guard (`scripts/guards/pybotScopeGuard.mjs`, Phase 0c) reads this file from the **base branch** of a
PR, so a PR can never approve its own gate. Only the owner changes a status, in a PR on a `pybot/` branch that
the owner merges. See [PLAN.md](PLAN.md#gates) for what each gate unlocks and the evidence to review.

| Gate | Status   | Approved by | Date       | Evidence                                                                                                                                       |
| ---- | -------- | ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| G1   | approved | JeffBuda    | 2026-12-21 | Owner approval to allow the PyBot IDE deploy coupling (navigateFallbackDenylist pybot-ide/pybot-docs entries) in the mobile bundle             |
| G2   | approved | JeffBuda    | 2026-12-21 | Owner blanket approval (2026-12-21): Phases 4–7 shipped in PR #401; proceed directly into Phase 8 mobile integration without extra gate pauses |
| G3   | approved | JeffBuda    | 2026-12-21 | Owner blanket approval (2026-12-21): ship Phase 8 enabled once automated tests and browser UAT pass; no further owner gate pauses needed       |

Allowed statuses: `pending`, `approved`. The guard accepts only the exact word `approved` in the Status column
of the row whose first cell is the gate id. Any other text counts as `pending`.
