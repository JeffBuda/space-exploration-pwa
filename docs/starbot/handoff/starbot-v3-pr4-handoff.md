# StarBot v3 handoff: PR 4 (universal fuzzy matching for named game entities)

Resume the second-phase StarBot program on the long-lived branch. Do not start a new branch.

## Where you work

- Worktree: `/home/jeff/.t3/worktrees/space-exploration-pwa/starbot-v3`
- Branch: `t3/starbot-v3` (push with `git push -u origin t3/starbot-v3`)
- Base: `origin/main`. The draft PR for this branch is #203 and already carries PRs 1 to 3. Push to it and update its description. Do not open a second PR.
- Do not touch the main checkout at `/home/jeff/space-exploration-pwa`.
- Dependencies are installed (`npm ci`). If `node_modules` is missing, run `npm ci`.

## Read first, in this order

1. `docs/starbot/starbot-second-phase-implementation-plan.md`: section 1 (the 12 rules), section 2 **PR 4** (line 254 onward), and section 4 (cross-PR definition of done). The file is LF in git and CRLF in the worktree; `tr -d '\r'` helps when grepping.
2. `CLAUDE.md` at the repo root: engine-first, lint and layering rules, comment policy, the pre-completion checklist, and the PR rules.
3. "PR 3 outcome" in `starbot-v3-pr3-handoff.md`, and "Carried-forward misses" below. Do not re-derive them.

## Current code (checked against the branch after PR 3)

- Matching: `src/lib/copilotMatch.ts`. `matchTarget(query, candidates)` returns `match` (exact, prefix or typo), `ambiguous` or `none`. Also `normalizeKey`, `levenshtein`, and `MatchCandidate` (`value`, `keys`). Extend this, do not add a second scorer.
- Candidate scopes: `src/lib/copilotTargetScope.ts`. `systemCandidates(state)` (revealed systems only), `bodyCandidates(systemIds, state)`, `elementCandidates()` (all 118 elements; keys are symbol and name), `matchInScopes` (first scope that matches at all), `listNames`.
- Target resolution: `src/lib/shipCopilotParser.ts`. `resolveTarget` and `interpretMatch` (wording per target type; a reference phrase such as "it" gets `UNCLEAR_REFERENCE_TEXT`), `resolveSystemCommand`, `resolveOrbit` (the ship's own system is searched first, then the other revealed systems), `resolveElement`, `resolveMine`, `resolveTrade`, `resolveProbe`.
- Entities: `src/lib/copilotEntityExtractor.ts` (`extractCopilotEntities`, with `EntityType`). The entity extractor and the parser both match, so a change to one must be checked against the other.
- Remembered entities and fog of war: `src/lib/copilotConversation.ts`. `isInReach` keeps a remembered system or body only while it is revealed. Elements always pass.
- PR 3 element path: `src/lib/copilotElementAnswer.ts` calls `matchTarget` on `elementCandidates()`. A change to matching changes the one-word mining answer too. Its tests are in `src/lib/copilotMining.test.ts`.
- Verb vocabulary: `src/lib/copilotVocabulary.ts` (`VERB_PHRASES`, `ARGUMENT_NOISE`, `NOISE_TOKENS`). Verb typos are not entity typos (see below).

## Known gaps to decide in PR 4 (`src/test/nlu/nluKnownGaps.ts`)

Each row below is a listed known gap. Remove a marker in the same change when its row starts passing.

- **Misspelled words (25 rows, `typo_misspelling`):** "the misspelled word is not matched". Many are misspelled command verbs ("tkae me to tesla", "scna the system", "stauts"), which PR 4's entity scope does not cover. Element and system typos ("mien iron", names) are in scope. Split the rows deliberately and say which were fixed.
- **`ambiguous_target-001`:** a prefix such as "Te" is proposed as a system. Requirement 5 (ask when ambiguous) applies.
- **`ambiguous_target-004, -010, -017, -021` and `ambiguous_intent-002`:** an "or" choice is acted on, not asked about.
- **`ambiguous_target-011, -019`:** a vague target is acted on, not asked about.
- **`ambiguous_target-023`:** a reference with no list behind it is acted on, not asked about.
- **`unsupported_capability-017, -018` ("Mine gold.", "Mine uranium."):** the classifier selects `mine_element`, but the row expects no intent. The session already refuses both on a body that cannot mine them, so only the intent is wrong. This is an entity-resolution question: decide whether an element the body does not offer should still be classified as mining.
- **`unsupported_capability-015` ("Save my game to the cloud."):** fuzzy-matches the file export command. PR 2's miss 8. Tighten it here or in PR 8, and say which.
- **`entity_before_verb` (8 rows) and `entity_after_verb` (2 rows):** the entity is read before or after the verb. Decide whether these are entity resolution (PR 4) or clause ordering (PR 12), and say so.
- Other rows are verb, phrase and classifier gaps (`synonym_paraphrase`, `indirect_command`, `polite_request`, `follow_up_reference`, `confirm_cancel`, `suggestion_advisory`, `quantity_unit`, `fog_hidden_target`). These are outside PR 4 unless a row turns on entity matching. Leave them listed and say why.

## PR 4 scope (from the plan, section 2, PR 4)

Make entity resolution consistent across the game. Systems, stars, bodies, elements and resources are in the game now. People, contracts and space bases are not in the engine (check before writing anything for them, and state that they are absent if so). Do not invent them.

Requirements:

1. Match canonical display names and supported aliases.
2. Normalize case, punctuation, spacing and harmless apostrophe differences.
3. Keep entity types distinct: a system never answers an element query, and a body never answers a system query.
4. Rank candidates deterministically.
5. Ask for clarification when candidates are ambiguous.
6. Respect discovery and visibility: unrevealed systems and hidden bodies are never candidates.
7. Do not reveal hidden candidates through error messages or suggestions.
8. Avoid overly aggressive matching of command verbs.

Acceptance criteria: test each entity type with exact matches, prefix matches, typographical errors, speech-to-text variations, aliases, same-name collisions, ambiguous near-matches and hidden entities. Expand the utterance benchmark with misspellings and realistic transcription errors (`corpusRobustness.ts`, `typo_misspelling` group; add a group only if the category count in `nluBenchmark.test.ts` still holds at 20).

## Rules PR 4 must keep

- Extend `copilotMatch.ts` and `copilotTargetScope.ts`. Do not write a second fuzzy algorithm, a second candidate list or a second entity resolver (plan rule 10).
- Hidden-state leakage is a release gate: no error message, suggestion, help line or fuzzy candidate may name an unrevealed system or body. Check `shipCopilotFogOfWar.test.ts` still passes, and add cases for each new error path.
- Every mutation still passes the planner and reducer-preview validation. PR 3 relies on this for the element answer.
- Questions, negation, conditionals and tentative forms never execute. `isAnswerableNow` requires no effect.
- Keep the NLU benchmark (`src/test/nlu/`) green. Remove a marker when its row passes. Add rows for each misspelling you fix.
- No new dependencies. No file moves. No `src/starbot/` migration (plan rule 11).

## Gates and commands

Run from the worktree root, in this order:

1. While iterating: `npx tsc --noEmit` and only the test files you touched.
2. `npm run format` (writes files), then `npm run verify -- --base=origin/main` once. Fix every FAIL as one batch, then run verify once more. Read full logs in `artifacts/verify/<gate>.log`.
3. If only the `test` gate fails on timeouts, re-run `npm run test:coverage` and `npm run diff-coverage` alone. Check the failing test name against the flake note in the owner's memory. Do not call it fixed; say it is unresolved in the PR.
4. `npm run build` and `npm run check:bundle`. The main chunk was at 244.7 KB gzipped against a 250 KB budget after PR 3. Keep the headroom in mind.
5. `npm run format:check` **last**, after every step that writes files, including the handoff docs.

This is a UI-free change (`src/lib/` and `src/test/nlu/`), so no Playwright, Storybook or screenshots, unless a PR 4 change touches a component.

Do not run `pkill -f "vite preview"`. Kill preview servers by PID.

## Git and PR rules

- Commit only on `t3/starbot-v3`. Commit messages end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Push to the same branch and update PR #203's description (`gh pr edit 203 --body-file`). The description order is: a natural-language summary, then a "Pull Request Explanation" (pseudocode, a Mermaid diagram, risks and gaps), then the `pr-audit-handoff` Code Review Bundle as the last section. Keep the PR 1, PR 2 and PR 3 sections, and add a PR 4 section. End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- The Code Review Bundle must state the diff coverage percentage and the verify result. It must say that no engine file changed, so mutation testing is skipped.
- Never merge. Never mark the PR ready for review.

## Definition of done for PR 4

- Every PR 4 acceptance criterion above is met and tested, for each entity type that exists in the engine.
- Each known gap listed above is either fixed (its marker removed) or stated as deferred, with the reason.
- `npm run verify -- --base=origin/main` passes, or each failing gate is named and proven unrelated.
- Diff coverage is at least 85%.
- The handoff is updated with a "PR 4 outcome" section, and the next PR's handoff is written in the same format. The next PR is PR 5 (system, star and body inspection), and its plan section is at line 310 of the plan.
