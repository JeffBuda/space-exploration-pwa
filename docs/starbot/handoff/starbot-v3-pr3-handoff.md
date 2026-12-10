# StarBot v3 handoff: PR 3 (complete mining command and element follow-up)

Resume the second-phase StarBot program on the long-lived branch. Do not start a new branch.

## Where you work

- Worktree: `/home/jeff/.t3/worktrees/space-exploration-pwa/starbot-v3`
- Branch: `t3/starbot-v3` (push with `git push -u origin t3/starbot-v3`)
- Base: `origin/main`. The draft PR for this branch is #203. Push to it; do not open a second PR.
- Do not touch the main checkout at `/home/jeff/space-exploration-pwa`.
- Dependencies are installed (`npm ci`). If `node_modules` is missing, run `npm ci`.

## Read first, in this order

1. `docs/starbot/starbot-second-phase-implementation-plan.md`: section 1 (the 12 rules), section 2 **PR 3**, and section 4 (cross-PR definition of done). Line endings are CRLF in the working tree.
2. `CLAUDE.md` at the repo root: engine-first, lint and layering rules, comment policy, the pre-completion checklist, and the PR rules.
3. "PR 1 outcome", "PR 2 outcome" (in `starbot-v3-pr2-handoff.md`) and "Carried-forward misses" below. Do not re-derive them.

## Current code (checked against the branch at `ba7f940`)

- Mining plan: `planMine` in `src/lib/copilotFlightPlanner.ts` (around line 185). It blocks on the wrong screen or an element that is not minable, and otherwise dispatches `SELECT_MINING_ELEMENT` (line 202). Mining runs on engine ticks after that.
- Mining parse: `resolveMine` in `src/lib/shipCopilotParser.ts`. An empty element query returns `Which element? Use a name or symbol, e.g. "iron" or "Fe".` (line 247). This has no list of options. That is the "Mine" alone gap.
- Reference step: `UNCLEAR_REFERENCE_TEXT` in `src/lib/copilotFallbacks.ts` (line 34). It runs before the speech-act check, so "If iron is available, mine it" gets "Which one do you mean?"
- Policy: `DIRECT_CHANGE_KINDS` in `src/lib/copilotActionPolicy.ts` holds only `mine`, so a mining command is `execute-without-confirmation`. The policy is decided in one place, `getCopilotActionPolicy`. Do not add a second one.
- Session: `src/lib/copilotSession.ts`. Greeting at line 153, `parsedStep` at 269, the policy switch at 288, the question short-circuit at 293, `executeNow` at 324.
- Conversation memory: `ReferableType` includes `element`, and `ConversationContext` has `lastCandidateList` (`src/lib/copilotTypes.ts`). Use these for the element follow-up. Do not build a second conversation state system.

## PR 3 scope (from the plan, section 2, PR 3)

Make mining a complete natural-language interaction.

Required utterances:
- "Mine iron", "Start mining iron", "I want to mine iron", "Mine some iron", "Mine the element iron": execute once, with no confirmation, through the planner and reducer-preview validation.
- "What can I mine here?" and "Can you mine iron?": questions. Answer them, and do not execute.

Missing element:
- "Mine" alone: reply "Which element would you like to mine?" and list the local minable elements (from the selected body's `minableElements`).
- A one-word reply ("Iron", "Fe") resolves as the answer to the pending mining question, through the existing conversation context.

Edge cases:
- Clear the pending mining question when the user changes topic, and when they cancel.
- Revalidate the element when the answer arrives.
- Ask for clarification when several elements are plausible.
- Explain when the element is unavailable (not minable here). Reject it.
- Never substitute a different element silently.

Acceptance criteria (from the plan):
- Missing-element follow-up works.
- One-word element response resolves correctly.
- Ambiguous element asks for clarification.
- Unavailable element is rejected.
- Valid mining executes once without confirmation.
- Questions, negation and conditional forms do not execute.

## Carried-forward misses (decide each one in PR 3, or say why it stays)

1. Compound lines drop a clause: `"Check probes, then buy 2 survey probes."` answers the read-only clause and ignores the change clause. The plan puts this in PR 3 or PR 12. It must refuse or mention the dropped clause. Do not ignore it.
2. Compound lines still ask for one confirmation for a mining step. Decide in PR 3. The plan says a valid mining step needs no confirmation, so a compound mining step should either run without confirmation or be refused with a reason. Say which.
3. "If iron is available, mine it" gets "Which one do you mean?" from the reference step. It still executes nothing. Reorder the check so the conditional is recognized first, or accept it. Say which.
4. "Mine" alone gives "Which element?" with no options. That is in scope: list the options.
5. "What can you do?" is intercepted by the greeting introduction. This belongs to PR 8. Leave it alone here.

## Rules PR 3 must keep

- One policy path: `getCopilotActionPolicy` decides confirmation. Do not add a mining-only branch in the session.
- Every mining change still passes the planner and reducer-preview validation. A rejected or blocked plan must not execute.
- Questions, negation, conditionals and tentative forms ("maybe I should mine iron", "don't mine iron") never execute. `isAnswerableNow` requires no effect.
- Read-only answers never create a proposal.
- Keep the NLU benchmark (`src/test/nlu/`) green. If a known-gap row starts passing, remove its marker from `nluKnownGaps.ts` in the same change.
- Update the existing prompt tests and the benchmark corpus for the new utterances.
- No new dependencies. No file moves.

## Gates and commands

Run from the worktree root, in this order:

1. While iterating: `npx tsc --noEmit` and only the test files you touched.
2. `npm run format` (writes files), then `npm run verify -- --base=origin/main` once. Fix every FAIL as one batch, then run verify once more.
3. If only the `test` gate fails on timeouts, re-run `npm run test:coverage` and `npm run diff-coverage` alone. Check the failing test name against the flake note in the owner's memory. Do not call it fixed. Say it is unresolved in the PR.
4. `npm run build` and `npm run check:bundle`.
5. `npm run format:check` **last**.

This is a UI-free change (`src/lib/` only), so no Playwright, Storybook or screenshots.

Do not run `pkill -f "vite preview"`. Kill preview servers by PID.

## Git and PR rules

- Commit only on `t3/starbot-v3`. Commit messages end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Push to the same branch and update PR #203's description. The PR description order is: summary, then a "Pull Request Explanation" (pseudocode, a Mermaid diagram, risks and gaps), then the `pr-audit-handoff` Code Review Bundle last. End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Never merge. Never mark the PR ready for review.

## Definition of done for PR 3

- All PR 3 acceptance criteria above are met and tested.
- Each carried-forward miss is either fixed or stated as deferred, with the reason.
- `npm run verify -- --base=origin/main` passes, or each failing gate is named and proven unrelated.
- Diff coverage is at least 85%.
- The handoff file is updated with a "PR 3 outcome" section, and the next PR's handoff is written in the same format.
