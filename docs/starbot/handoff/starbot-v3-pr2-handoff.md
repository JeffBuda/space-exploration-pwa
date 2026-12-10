# StarBot v3 handoff: PR 2 (phase-aware status)

Resume the second-phase StarBot program on the long-lived branch. Do not start a new branch.

## Where you work

- Worktree: `/home/jeff/.t3/worktrees/space-exploration-pwa/starbot-v3`
- Branch: `t3/starbot-v3` (tracks `origin/main`; push with `git push -u origin t3/starbot-v3`)
- Base: `origin/main` at `0950440` (the second-phase plan landed in PR #202).
- Do not touch the main checkout at `/home/jeff/space-exploration-pwa`. It is behind `origin/main`.
- Dependencies are already installed here (`npm ci`). If `node_modules` is missing, run `npm ci`.

## Read first, in this order

1. `docs/starbot/starbot-second-phase-implementation-plan.md`: section 1 (architecture and the 12 non-negotiable rules), section 2 **PR 2**, and section 4 (cross-PR definition of done).
2. `CLAUDE.md` at the repo root: engine-first, lint and layering rules, comment policy, the pre-completion checklist, and the PR rules.
3. "PR 1 outcome" and "Carried-forward misses" below. Do not re-derive them.

Note: CLAUDE.md names `docs/starbot/README.md`, `DECISIONS.md` and `PLAN.md`. Those files are not on `origin/main` (PR #202 replaced them with the plan). Record decisions in the PR description until the owner restores a decision log.

## PR 1 outcome (done on this branch)

Scope was plan PR 1: conversational behaviour, greetings and confirmation policy.

- `src/lib/copilotGreeting.ts`: greeting and introduction detection. Matches only when the whole line is a greeting. "Hi, what's my cargo?" still runs the cargo command.
- `src/lib/copilotActionPolicy.ts`: `getCopilotActionPolicy(proposal, state)` returns `read-only`, `execute-without-confirmation`, `requires-confirmation`, `clarification-required` or `not-executable`. The session asks this, never the raw text.
  - Read-only commands are `read-only` unless they have a plan effect (clipboard or file download). Those stay `requires-confirmation`.
  - Only `mine` is `execute-without-confirmation`.
- `src/lib/copilotSpeechReplies.ts`: replies for question, suggestion, negation and condition lines. Questions are answered from the planner ("That's possible now: ..." or "Not right now. ..."). Nothing is proposed for them.
- `src/lib/copilotNormalization.ts`: `questionSubject()` strips "can i" and similar leads, for the answer path only. Speech-act classification still runs on the full text.
- `src/lib/copilotSession.ts`: greeting step, `executeNow` for valid mining, policy switch in `parsedStep`.
- Copy that promised "I always ask before acting" was changed in the identity answer, help text, and the chat welcome (`ChatTab.tsx`).
- Tests: `copilotGreeting.test.ts`, `copilotActionPolicy.test.ts`, `copilotSessionPolicy.test.ts`, and updates to the existing session, follow-up, compound and parser tests. `nluKnownGaps.ts` drops the marker for `multi_clause-011`.
- Gates: `npm run verify -- --base=origin/main` passed all nine gates. Diff coverage was 93.5%. `npm run build` and `check:bundle` passed.

## PR 2 scope (from the plan, section 2, PR 2)

Make status contextual to the player's screen and phase. Extend the existing status intent. Do not add a parallel command.

- Status stays read-only, with no proposal and no confirmation.
- Mining status must include: location (where the ship is), element being mined, remaining time, quantity already in cargo, and relevant capacity constraints if available.
- Other phases get concise status where the engine exposes real data: normal exploration (current system or body, ship condition), warp and transit (destination, progress, remaining time), orbit, landing and takeoff (body and operation progress), probe operation (active probe and state), space base (base and services).
- Use authoritative game-state fields. Do not invent progress values or timers.
- Table-driven tests for the major phases. Include zero, partial and completion boundaries for mining progress.
- No hidden-information leaks. Responses stay concise.

Files to inspect first: `src/lib/copilotInfoPlanner.ts` (`planInfoCommand`, the status path), `src/lib/copilotPlanSupport.ts`, `src/lib/copilotTypes.ts` (`InfoCommand`), the `GamePhase` type in `src/engine/gameStateMachine.types.ts`, mining fields in the engine (`selectedBodyId`, any extraction timer and cargo fields), and the transit `activeHop` field used in `src/test/nlu/nluScenarios.ts`.

## Rules PR 2 must keep from PR 1

- Read-only answers never create a proposal. `isReadOnlyCommand` and `getCopilotActionPolicy` decide this. Do not add a second policy path.
- Answers to questions must not run actions or effects. `isAnswerableNow` requires no effect.
- Keep the NLU benchmark (`src/test/nlu/`) green. If a known-gap row starts passing, remove its marker from `nluKnownGaps.ts` in the same change.

## Carried-forward misses (fix in the named PR, or say why not)

1. Compound lines: `"Check probes, then buy 2 survey probes."` answers the read-only clause and silently drops the change clause. Fix in PR 3 or PR 12. It must refuse or mention the dropped clause, not ignore it.
2. Compound lines still ask for one confirmation for mining steps. Mining is not auto-executed inside a compound line. Decide in PR 3.
3. "If iron is available, mine it" gets "Which one do you mean?" from the reference step, which runs before the speech-act check. It still executes nothing. Reorder or accept it, and say which.
4. "Mine" alone gives "Which element? ..." with no options. That is PR 3.
5. "What can you do?" is intercepted by the greeting introduction before the help command. PR 8 should make help the owner and decide whether the introduction stays.
6. Answers to "Should I...?" are feasibility statements, not advice. Advice is PR 10.
7. Copy chat log is still confirm-gated (export). The plan says no confirmation for copying. Decide in PR 11, where the copy feature is built.
8. "Save my game to the cloud." fuzzy-matches `export --file` and proposes a download. This is pre-existing. The confirm gate protects it. Tighten in PR 4 or PR 8.
9. Behaviour change to tell the owner: read-only commands such as status, `tell me about X` and cargo are now answered at once, with no "Proceed?". This matches the plan's confirmation table.
10. The welcome copy changed in a visible drawer. Screenshots from PR 1 are in the PR description.

## Gates and commands

Run from the worktree root, in this order:

1. `npm run format` (writes files), then `npm run verify -- --base=origin/main`.
2. If only the `test` gate fails on timeouts, re-run `npm run test:coverage` and `npm run diff-coverage` alone. Check the failing test name against the flake note in the owner's memory. Do not call it fixed; say it is unresolved in the PR.
3. `npm run build` and `npm run check:bundle`.
4. `npm run format:check` **last**, after every step that writes files.

Do not run `pkill -f "vite preview"`. Kill preview servers by PID.

## Git and PR rules

- Commit only on `t3/starbot-v3`. Commit messages end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Push to the same branch. The draft PR for this branch already exists after PR 1. Push to it and update its description. Do not open a second PR for the same branch.
- Structure the PR description: summary, then a "Pull Request Explanation" (pseudocode, a Mermaid diagram, and risks and gaps), then the `pr-audit-handoff` Code Review Bundle as the last section. End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Screenshots: attach them with `gh pr edit --attach` only if UI changed. Keep PNGs in the scratchpad, never in git. The gh CLI is 2.106.1, so attachments are supported.
- Never merge. Never mark the PR ready for review.

## Definition of done for PR 2

- All PR 2 acceptance criteria in the plan are met and tested.
- `npm run verify -- --base=origin/main` passes, or each failing gate is named and proven unrelated.
- Diff coverage is at least 85%.
- The handoff file is updated: a "PR 2 outcome" section and the next PR's handoff at `docs/starbot/handoff/starbot-v3-pr3-handoff.md`.
