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

## PR 3 outcome (done on this branch, on top of `accfaab`)

Scope was plan PR 3: mining as a complete natural-language interaction. Everything goes through the existing parser, `planMine`, reducer-preview validation and `getCopilotActionPolicy`. The element question reuses `lastCandidateList` (options with `type: 'element'`), and the answer is read through `liveOptions`. No second conversation state.

What now works:

- **Direct orders run once, with no confirmation:** "Mine iron", "Start mining iron", "I want to mine iron", "Mine some iron", "Mine the element iron". "start mining" and "mining" are verb phrases (`copilotVocabulary.ts`). "some" and "element" are argument noise.
- **Questions never run:** "Can you mine iron?" used to dispatch mining. The normaliser read "can you" as a polite request, so this was a safety bug. A "can you" line without "please" is an ability question. When it asks for a direct order, the session answers "That's possible now: Mine Iron (Fe). Give the order when you want it." (`parsedStep`, on the `execute-without-confirmation` branch only). "What can I mine here?" is an onboarding how-to (`what can (i|we) mine`). Landed, it lists the minable elements. Off a landing, it gives the mining guidance.
- **Missing element:** "Mine" alone replies "Which element would you like to mine? You can mine here: Iron (Fe), Carbon (C)." The options are kept as `lastCandidateList` for one turn (`src/lib/copilotMiningPrompt.ts`, called from `resolveMine`). Off a landing, it gives the planner's reason instead of a question.
- **One-word answer:** `src/lib/copilotElementAnswer.ts` reads a single word as `mine <word>` only when an element list is open, the word names an element, and it is not a command word, a confirm or cancel word, or a reference such as "it". The result goes through the parser and planner again. "Iron", "Fe" and "the second one" execute. "Ca" on Earth is refused as not minable. "Cal" asks which one.
- **Question dropped:** a topic change clears the list (the existing `withoutOptions` path). "cancel", "no" and "never mind" with an open list reply "Cancelled." and clear it.
- **Compound lines:**
  - `then` is now a clause link (`copilotClauses.ts`). "Check probes, then buy 2 survey probes." is two clauses. The probe status is answered, and the purchase is proposed for yes, or explained if blocked. The purchase used to be dropped without a word.
  - A mining order inside a longer line is refused with a reason: "“mine iron” runs at once, so give it on its own." Compound lines never dispatch actions, so this was chosen over running the order.
  - A condition StarBot cannot check is refused before the command is read. "If iron is available, mine it" now says "I can't check “iron is available” yet. I can only check “if I have enough” Energy." It used to say "Which one do you mean?".
- **One definition of direct changes:** `runsWithoutConfirmation(command)` in `copilotActionPolicy.ts` is used by `getCopilotActionPolicy` and by the compound planner. The session has no mining-only branch.

Behaviour changes to review:

- "Can you mine iron?" used to execute. It is now answered and never runs.
- "Check status, then mine iron" and "Land, then mine iron" used to run the mining and drop the other clause. They are now refused with a reason.
- "Mine" alone off a landing now gives the mining reason, not "Which element?".
- A one-word reply after an element question is read as the element. It used to get "Sorry, I didn't catch a command."
- Typing an element name that is offered in an ambiguity list (for example "Calcium" after "Cal") now picks it. Only element lists do this.
- "Could you please mine iron?" still executes. The NLU corpus expects that.

Decision for the owner: the "can you" rule applies only to direct orders. "Can you take me to Mars?" still proposes and waits for yes. The classifier and the NLU corpus treat that phrasing as a polite request, and changing it is outside this PR.

Carried-forward misses (PR 2 list, and this PR's list):

1. Compound dropped clause: fixed. The purchase is proposed or explained (see above).
2. Compound mining confirmation: refused with a reason, not run. A compound line never dispatches an action, so the player gives the order on its own.
3. "If iron is available, mine it": the condition is checked before the command is read. It is refused with the condition reason and runs nothing.
4. "Mine" alone with no options: fixed, the options are listed.
5. "What can you do?" is intercepted by the introduction: left alone, for PR 8.
6. "Save my game to the cloud." fuzzy-matches the export file command: not touched here, for PR 4 or PR 8.

Tests:

- `src/lib/copilotMining.test.ts` (new, 34 tests). Every required utterance; questions, negation and conditionals; the missing-element question and its answers; the ordinal pick; the typo note; topic change; cancel; an unavailable element; an ambiguous one; revalidation after a pick; and the compound and condition refusals.
- `src/lib/shipCopilotParser.test.ts`: "mine" in the hub now asserts the mining reason. New tests cover "start mining", "mining", and the minable options.
- `src/lib/copilotCompound.test.ts`: a new block, "a clause is never dropped from a longer line" (four tests).
- `src/lib/copilotClauses.test.ts`: a bare `then` splits a clause.

NLU benchmark (`src/test/nlu/`):

- `nluKnownGaps.ts`: the marker for `multi_clause-026` ("Dock, then buy 2 recon probes.") is removed. The row passes now.
- `corpusRobustness.ts`: `multi_clause-011` ("Check probes, then buy 2 survey probes.") expects `proposed` instead of `none`. The old `none` recorded the dropped clause. The buy is now one proposal waiting for yes.
- New rows, each on an existing category: `direct_command` +4 ("Start mining iron.", "I want to mine iron.", "Mine some iron.", "Mine the element iron."); `question_with_command_verb` +2 ("Can you mine iron?", "What can I mine here?"); `conditional_request` +1 ("If iron is available, mine it."). The `landed` scenario has no selected body, so the rows check the intent, as the existing mining rows do.
- Result: 53 passing, 1 skipped, no regressions, no stale markers. Full copilot, shipCopilot and NLU suites: 648 passing, 1 skipped (607 before this PR).

Gates, in order:

1. `npx tsc --noEmit`: PASS (run after each batch).
2. `npm run format`: rewrote this handoff (a blank line before each list) and the touched sources. Formatting only.
3. `npm run verify -- --base=origin/main`, first run: 8 of 9 passed. `lint` failed on `max-lines`: `shipCopilotParser.ts` had 364 code lines, the budget is 350. Fixed by moving the bare-"mine" question into `src/lib/copilotMiningPrompt.ts`.
4. `npm run verify -- --base=origin/main`, second run: 9 of 9 PASS (format, typecheck, knip, knip:prod, depcruise, guards, lint, test, diff-coverage). The test gate did not flake: 5362 passing, 9 skipped. Diff coverage is 97.7% (125 of 128 changed executable lines). The three uncovered lines are `copilotSession.ts` 359–360 (the blocked branch of `executeNow`, unchanged; `submitCopilotInput` cannot reach it because the parse already sets `rejection`) and `copilotSpeechReplies.ts` 45 (pre-existing).
5. `npm run build`: PASS. `npm run check:bundle`: PASS. The main chunk is `index-*.js` at 244.7 KB gzipped against a 250 KB budget, so about 5 KB of headroom. PR 4 should watch it.
6. `npm run format:check`: run last, after the docs. See the PR for the result.

No UI changed (`src/lib/` only), so no Playwright, Storybook or screenshots.

Gaps and deferrals:

- "What can you do?" is PR 8 (see item 5 above).
- An element list lasts one turn. An answer after any other line is not read as an element. This is deliberate: the list is cleared by any other line.
- An element answer is one word ("Iron, please." is accepted). "iron ore" is not.
- The compound refusal means the player types "mine iron" alone (one more turn).
- "mine element" with nothing else still reads "element" as a name and says it found no such element. The noise rule applies only when another word remains.
- The "can you" rule covers direct orders only (see the decision above).
