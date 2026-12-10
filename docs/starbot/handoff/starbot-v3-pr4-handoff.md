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

## PR 4 outcome (done on this branch, on top of `562d42f`)

Scope was plan PR 4: entity resolution consistent across the named things the engine has. Everything goes through `copilotMatch.ts` (one scorer), `copilotTargetScope.ts` (one candidate list per type) and the existing parser. No engine file changed.

Scope facts, checked against the engine (the PR 4 handoff said contracts were absent; that was wrong):

- Systems: `StarNode`, revealed only through `revealedNodeIds`. Bodies: `CelestialBody`. Elements: the 118 periodic-table entries.
- Contracts exist: `ContractListing` has `passengerName`, and `activeContracts` is in the state. No copilot command takes a contract, so there is nothing to match yet. Contract matching waits for PR 5 (inspection), which also owns hidden-contract rules.
- Space bases: no entity. A base is `StarNode.hasSpaceport`.
- People: only passenger names on contracts. No NPC model.
- Hidden bodies: there is no per-body flag. A body is hidden only because its system is unrevealed.

What changed:

- `copilotMatch.ts`: one scorer. `editDistance` (private) counts an adjacent swap as one edit: "iorn" → "iron" and "tesal" → "tesla" are one edit. `normalizeKey` drops a possessive `'s` and apostrophes. A prefix shorter than three letters that fits one candidate returns `ambiguous`, so the caller asks rather than picks: "Te" no longer proposes Tesla. Ties keep candidate order, so results are deterministic.
- `copilotTargetScope.ts`: the one home of candidate lists. `reachableSystemIds` puts the ship's own system first. The element list is built once. The extractor's duplicate lists were removed.
- `copilotEntityExtractor.ts`: reads the shared scope. New `choices` field: two targets joined by "or" (a target on one side, and another target or a free word on the other). Numbers and articles between are skipped. Command words and filler are not free words, so "Land or take off" is not a choice.
- `copilotIntentClassifier.ts`: reason `target_choice` selects no intent and replies "Which one do you mean: “a” or “b”? Name one at a time." `REFUSING_REASONS` lists the reasons the parser refuses.
- `copilotTargetReply.ts` (new): `Target`, `Failure`, the three labels and `interpretMatch`. Moved here from `shipCopilotParser.ts`, which was 365 code lines against the 350 budget. The move is code only.
- `shipCopilotParser.ts`: `tokenize` drops a possessive through `stripPossessives` (`copilotNormalization.ts`). Pronoun contractions such as "it's" keep their meaning. The `export_file` verbs ("save", "download") run only when every argument is in `FILE_SAVE_WORDS` (`copilotVocabulary.ts`). Otherwise the reply is "I can only save the chat log as a file. Say “save” to download it."
- Corpus (`src/test/nlu/`): 6 typo rows appended to the end of `typo_misspelling` (027 to 032: "tessla", "Lunaa", "Eath", "caron", "irno", and "Gost", which is hidden). 2 rows appended to the end of `ambiguous_target` ("Take me to Ke.", "Mine iron or carbon."). Existing row ids did not move.
- `nluKnownGaps.ts`: 10 markers removed (see below). Remaining gaps regrouped by cause.

Known-gap decisions (each row in `nluKnownGaps.ts`):

| Row(s)                                                             | Decision                                             | Why                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typo_misspelling-009` ("tesal")                                   | Fixed                                                | Entity typo, one adjacent swap.                                                                                                                                                                                                                                                                                               |
| `typo_misspelling-011` ("iorn")                                    | Fixed                                                | Entity typo, one adjacent swap.                                                                                                                                                                                                                                                                                               |
| `typo_misspelling` rest (001–008, 012–024, 026)                    | Deferred                                             | Misspelled command verbs ("stauts", "landd", "warpp", "bye", "selll", "orbti", …). Verb typos are outside entity scope and requirement 8 keeps verb matching exact. Owner: PR 8 (parser-error recovery).                                                                                                                      |
| `typo_misspelling-004` ("mien iron")                               | Deferred                                             | The handoff listed it as in scope. "mien" is a misspelled verb (mine), so it stays with the verb rows.                                                                                                                                                                                                                        |
| `typo_misspelling-025` ("sel Tesla")                               | Deferred                                             | Misspelled verb. A three-letter element prefix also reads "sel" as Selenium. Changing that prefix rule would change PR 3's "Cal" answer, so it waits for PR 12.                                                                                                                                                               |
| `ambiguous_target-001` ("Take me to Te")                           | Fixed                                                | Short prefix now asks: "“te” is too short to be sure. Did you mean Tesla?"                                                                                                                                                                                                                                                    |
| `ambiguous_target-004, -010, -017, -021` ("or" choices)            | Fixed                                                | `choices` from the extractor, `target_choice` in the classifier.                                                                                                                                                                                                                                                              |
| `ambiguous_intent-002` ("Land or take off")                        | Deferred                                             | Two commands joined by "or", no target. This is intent ranking, not entity resolution.                                                                                                                                                                                                                                        |
| `ambiguous_target-011, -019` (vague targets)                       | Deferred                                             | No entity to resolve. The inspection vocabulary (PR 5) may cover some of them.                                                                                                                                                                                                                                                |
| `ambiguous_target-023` ("Scan the other one.")                     | Deferred                                             | A reference with no list behind it. PR 7.                                                                                                                                                                                                                                                                                     |
| `unsupported_capability-015` ("Save my game to the cloud.")        | Fixed                                                | Verb overreach (requirement 8). "save" now runs only for the chat log.                                                                                                                                                                                                                                                        |
| `unsupported_capability-017, -018` ("Mine gold.", "Mine uranium.") | Decided: still mining. Expectation changed.          | The classifier reads the word as mining, and availability is the planner's job. PR 3 already refuses an unavailable element with a reason. The row now expects `mine_element`, with outcome still `none`. The owner may overturn this. The other option was "Sorry, I didn't catch a command", which is worse for the player. |
| `unsupported_capability-019` ("Scan the whole galaxy.")            | Deferred                                             | A scope word, not an entity. Classifier.                                                                                                                                                                                                                                                                                      |
| `entity_before_verb` (8 rows) and `entity_after_verb` (2 rows)     | Decided: PR 12 (clause ordering and phrase coverage) | All 10 fail at the classifier: the intent is null or wrong. "Tesla, plot a route." extracts Tesla correctly. A parser fallback to a clause entity would not turn any row green, so it is deferred.                                                                                                                            |
| `fog_hidden_target` (003, 004, 009, 020, 021, 022)                 | Deferred                                             | Classifier and fog rules. A real wrong-target risk remains: "Scan Ghost" scans the current system. A general rule for unknown proper nouns would also refuse "Check status", so it is not a PR 4 fix.                                                                                                                         |

Behaviour changes to review:

- "Te" (or any two-letter prefix that fits one revealed system or body) asks instead of proposing.
- A choice between two targets ("Go to Kepler or Tesla.", "Buy iron or carbon.") asks, and nothing is proposed.
- "Save my game" is refused. "save", "download", "save the transcript" and "save to file" still save the chat log.
- "Tesla's" is read as "Tesla". It no longer gets a typo note.
- Swaps now count as one edit. Over the NLU corpus, only "iorn" and "irno" gain a match. Over a 73,000-word English word list, 17 words gain an element match, for example "leda" (lead), "oliver" (silver) and "pickle" (nickel). The corpus is the realistic test, and the dictionary is the stress test. I kept the change because transposition is the common typo and speech error for names.
- The two-letter prefix rule also applies in the extractor, so "so" no longer becomes Sol.

Unexpected on-disk edit (for the owner):

- During this PR, `src/lib/copilotTargetScope.ts` changed on disk after my write. Line 9 gained an import of `matchInScopes as matchFirstScope` from `./copilotMatch`, which does not export it. That line was a compile error. I removed only that import line and left everything else in the file as it was. I did not find another process writing to this worktree. The other Claude process runs from a different directory. Notices about other files changing matched my own writes.

Tests:

- `src/lib/copilotEntityResolution.test.ts` (new, 47 tests): each entity type with exact, alias (id, symbol, name), prefix, typo, speech-style (doubled and transposed), possessive, same-name and near-miss collisions, the ship's-own-system preference, hidden entities, the "or" choice, the short prefix, and the file-save guard.
- `src/lib/copilotMatch.test.ts`: swap distance, the four-letter budget, possessives, the short-prefix ambiguity, and deterministic ties.
- `src/lib/copilotEntityExtractor.test.ts`: `choices` cases (targets, free words, numbers, articles, and "or" between commands).
- `src/lib/shipCopilotFogOfWar.test.ts`: the three new error paths name nothing unrevealed.
- Full copilot, shipCopilot and NLU suites: 706 passing, 1 skipped (was 648 passing before this PR).

NLU benchmark (final): 532 utterances. 450 pass, 82 known gaps, 0 regressions, 0 stale markers, 0 unsafe mutation proposals, 0 hidden-entity leaks. Was 432 pass and 92 gaps.

Gates, in order:

1. `npx tsc --noEmit`: PASS (after each batch).
2. `npm run format`: PASS (wrote the touched sources).
3. `npm run verify -- --base=origin/main`, one run: 9 of 9 PASS (format, typecheck, knip, knip:prod, depcruise, guards, lint, test, diff-coverage). The test gate did not time out. 5420 passing, 9 skipped. Diff coverage is 98.5% (200 of 203 changed executable lines). No re-run was needed.
4. `npm run build`: PASS. `npm run check:bundle`: PASS. The main chunk is `index-*.js` at 245.2 KB gzipped against a 250 KB budget. PR 3 was 244.7 KB, so PR 4 added 0.5 KB and has about 4.8 KB of headroom.
5. `npm run format:check`: run last, after the docs. The result is in the PR.

Engine: `src/engine/` has no diff, so mutation testing is skipped. No UI file changed, so no Playwright, Storybook or screenshots.

Gaps and deferrals:

- "Earth or the moon" is not a choice. "the moon" reads as argument noise, so the rule never sees a target on that side. Known limit.
- A choice rule can also catch a question: "Mine iron or should I wait?" asks "Which one: iron or should?" It executes nothing.
- Choice and short-prefix replies show names in lower case, as the existing replies do.
- Verb typos (the 24 rows above) stay open until PR 8.
- Contract, base and passenger matching wait for PR 5, which owns the inspection rules.
