# Pull Request — Space Exploration PWA

## Summary

Natural-language summary of what changed and why.

## What Changed

- Bullet list of files touched and behavior changed.

## Verification Gates

- [ ] `tsc --noEmit` — PASS
- [ ] `npm run lint` — PASS
- [ ] `npm run test -- --run` — PASS (X/Y tests)
- [ ] `npm run build` — PASS
- [ ] `npx knip || true` — PASS (if configured)
- [ ] Anti-slop audit — CLEAN (no forbidden frameworks/mechanics/storage/timers; no `src/engine` boundary leaks)
- [ ] `docs/CODEBASE_SNAPSHOT.md` refreshed via `node scripts/generate-snapshot.mjs`

## Pull Request Explanation

Explain this PR to a reviewer who has not read the diff:

- Walk through the new or changed logic in **pseudocode**.
- Include at least one **Mermaid diagram** (flowchart, sequence, or state) of the flow, state transitions, or components affected.
- **Call out risks and gaps:** untested paths, behavior changes that could affect existing saves or flows, assumptions, known limitations, and anything deliberately deferred.

## New minigame (delete this section if the PR adds no minigame)

- [ ] Scope guard passes: only `src/minigames/<slug>/`, its story and its registration lines changed
- [ ] Balance report attached (oracle win rate, median steps)
- [ ] Human playtest note: touch ergonomics and readability at 390 px
- [ ] A golden hash change has its row in the game's ledger (`docs/starbot/decisions/minigames/<slug>.md`)
- [ ] `npm run minigames:check` passes

## Code Review Bundle

`## 🔍 Code Review Bundle` — output of the `pr-audit-handoff` skill appended below. This is the last substantive section of this PR description so reviewers can cross-check it against the Living Design & Architecture Bible without hunting past unrelated text.

---

🤖 Generated with [Claude Code](https://claude.com/claude-code)
