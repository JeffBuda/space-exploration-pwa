# PyBot / AutoPylot Documentation

This directory holds the active implementation plan and scope-guard gate status for **AutoPylot & Phase 1 Programmable Probes**.

- [Implementation Plan](PLAN.md) — AutoPylot, Phase 1 Recon Probes, explicit-import Python VM, `Comms → Drones` & `Comms → Log`, in-game Full-Screen Editor, and `PyBotIDE` Visual Studio–style debugger.
- [IDE Breakpoints Plan](BREAKPOINTS.md) — Tier B breakpoints and stepping for PyBotIDE, split into five PRs with exact runbooks under `breakpoints/`.
- [Owner Gates](GATES.md) — Gate approval statuses (`G1`–`G3`) read by `scripts/guards/pybotScopeGuard.mjs` and `scripts/check-bundle-budget.mjs`.
- **Published Player Docs (`pybot-docs/`)** — Player guide, language keyword matrix, PyBotVM runtime guide, PlayKit/Game API, checked example scripts, PyBot IDE guide, and typed `mkdocstrings` reference built from `mkdocs.pybot.yml` (`npm run pybot:docs:check`, `npm run pybot:docs:build`).
