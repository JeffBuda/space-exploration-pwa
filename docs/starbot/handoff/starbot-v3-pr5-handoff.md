# StarBot v3 handoff: PR 5 (system, star and body inspection)

Resume the second-phase StarBot program on the long-lived branch. Do not start a new branch.

## Where you work

- Worktree: `/home/jeff/.t3/worktrees/space-exploration-pwa/starbot-v3`
- Branch: `t3/starbot-v3` (push with `git push -u origin t3/starbot-v3`)
- Base: `origin/main`. The draft PR for this branch is #203 and already carries PRs 1 to 4. Push to it and update its description. Do not open a second PR.
- Do not touch the main checkout at `/home/jeff/space-exploration-pwa`.
- Dependencies are installed (`npm ci`). If `node_modules` is missing, run `npm ci`.

## Read first, in this order

1. `docs/starbot/starbot-second-phase-implementation-plan.md`: section 1 (the 12 rules), section 2 **PR 5** (the heading "PR 5 — System, star, and body inspection"), and section 4 (cross-PR definition of done). The file is LF in git and CRLF in some checkouts; `tr -d '\r'` helps when grepping.
2. `CLAUDE.md` at the repo root: engine-first, lint and layering rules, comment policy, the pre-completion checklist, and the PR rules.
3. "PR 4 outcome" in `starbot-v3-pr4-handoff.md`, and "Carried-forward misses" below. Do not re-derive them.

## Current code (checked against the branch after PR 4)

- Matching: `src/lib/copilotMatch.ts`. `matchTarget(query, candidates)` returns `match`, `ambiguous` or `none`. A prefix shorter than three letters that fits one candidate returns `ambiguous`, so the caller asks rather than picks. `normalizeKey` drops a possessive `'s` and punctuation. The edit distance is private and counts an adjacent swap as one edit. Extend this file, do not add a second scorer.
- Candidate scopes: `src/lib/copilotTargetScope.ts`. `systemCandidates(state)` (revealed systems only), `reachableSystemIds(state)` (the ship's own system first, then the other revealed systems), `bodyCandidates(systemIds, state)`, `elementCandidates()` (all 118 elements), `matchInScopes`, `listNames`.
- Replies: `src/lib/copilotTargetReply.ts` (moved out of `shipCopilotParser.ts` in PR 4 to stay under the 350-line budget). `interpretMatch` turns a match into a target id, a question, or a "not on my charts" reply. The labels are `SYSTEM_LABELS`, `BODY_LABELS`, `ELEMENT_LABELS`.
- Target resolution: `src/lib/shipCopilotParser.ts`. `resolveTarget`, `resolveSystemCommand`, `resolveOrbit` (the ship's own system is searched first), `resolveElement`, `resolveMine`, `resolveTrade`, `resolveProbe`. A file-save verb ("save", "download") is refused unless its words are in `FILE_SAVE_WORDS` (`copilotVocabulary.ts`).
- Entities: `src/lib/copilotEntityExtractor.ts`. `extractCopilotEntities` returns entities, `unresolvedMentions`, `ambiguities` and `choices` ("A or B" between two targets). It reads candidates from `copilotTargetScope.ts`, so the parser and the extractor agree.
- Classifier: `src/lib/copilotIntentClassifier.ts`. Reason `target_choice` selects no intent. `REFUSING_REASONS` lists the reasons the parser refuses instead of proposing.
- Existing system inspection: the `info` command (`CopilotCommand` kind `info` with a `systemId`) is handled by `planInfo` in `src/lib/copilotRoutePlanner.ts`. It reports safety, spaceport, frontier, body count, spectral hints and distance from here. The verbs are "inspect", "tell me about", "how far away is", "telemetry" and "info" (`copilotVocabulary.ts`). The intent is `inspect_location` in `copilotIntentCatalog.ts`, with a `location` slot.
- Bodies: `src/engine/gameStateMachine.types.ts`, `CelestialBody` (`id`, `systemId`, `parentBodyId` for a moon, `kind` `planet` or `moon`, `safety`, `resourceHints`, `minableElements`, `landingDuration`). There is no per-body hidden flag: a body is hidden only because its system is unrevealed.
- Systems: `StarNode` (`safety`, `hasSpaceport`, `isFrontier`, `bodyCount`, `resourceHints`). `bodyCount` is the generated total, not the number the player has discovered. PR 5 must separate the two.
- Space bases: there is no base entity. A base is `StarNode.hasSpaceport`.
- Contracts: `ContractListing` (`passengerName`, `elementSymbol`, `elementQuantity`, `originSystemId`, `destinationSystemId`, `timeLimitSeconds`, `bidCredits`) and `ActiveContract` (`activeContracts` in the state). No copilot command reads a contract yet. Find where the Job Board listings are stored before you write any contract answer (`grep -rn ContractListing src/`).
- Test fixture: `src/test/copilotFixture.ts`. Sol has Earth and Luna as listed bodies. Kepler-186 has `bodyCount` 5 but no listed bodies. Tesla is revealed, and Ghost is hidden.

## PR 5 scope (from the plan, section 2, PR 5)

Implement a read-only system, star and body inspection intent. Support the forms "What's at [system]?", "What's in [system]?", "Tell me about [star]", "What planets are here?", "Is there a space base here?", "What contracts are available here?" and "What elements are for sale?". The plan's locator "system/star:moon" is a user-facing idea, not a game identifier: inspect the real ids (`sol`, `sol-earth`, `sol-luna`, with `parentBodyId` giving a moon's planet) before you choose a syntax. Do not assume it is already a canonical form.

System-level inspection should include, where supported and visible: known elements and resources (`resourceHints`, and `minableElements` only when scanned), the planet and body count (discovered and generated, shown separately), the star count, space base presence and details, available contracts, and elements for sale (from the real market inventory, not from the resources a system contains).

Star and body inspection returns the relevant local details the game model supports.

Requirements:

1. Clearly distinguish discovered counts from generated totals.
2. Do not reveal undiscovered bodies, unscanned resources, or hidden contracts.
3. Do not confuse resources present in a system with resources actually for sale.
4. Use the actual market and base inventory.
5. Keep responses concise, with a follow-up drill-down.
6. Queries require no confirmation (`getCopilotActionPolicy` `read-only`).
7. Ambiguous targets trigger clarification (use `interpretMatch` and `matchInScopes`; do not write a second resolver).

Acceptance criteria: the locator forms work; counts are accurate and respect discovery; contract and base details match the authoritative state; for-sale elements come from real inventory; ambiguous targets trigger clarification; no hidden information leaks; queries require no confirmation.

## Rules PR 5 must keep

- One policy path through `getCopilotActionPolicy`. A query is `read-only`. Nothing in PR 5 mutates state.
- Mining goes through the planner and reducer-preview validation (PR 3). Questions, negations and conditionals never execute. `isAnswerableNow` requires no effect.
- Fog of war is a release gate. No error message, suggestion, help line, count or fuzzy candidate may name an unrevealed system or body, and a count may not reveal an undiscovered body. Keep `shipCopilotFogOfWar.test.ts` and `copilotEntityResolution.test.ts` green, and add cases for each new reply.
- Extend `copilotTargetScope.ts`, `copilotMatch.ts` and `copilotTargetReply.ts`. Do not write a second candidate list or a second entity resolver (plan rule 10).
- The NLU benchmark (`src/test/nlu/`) stays green. Remove a marker when its row passes. Add rows for the new forms. Category count stays at 20.
- No new dependencies. No file moves. No `src/starbot/` migration (plan rule 11).

## Carried-forward misses (from PR 4, decide each one in PR 5, or say why it stays)

1. `ambiguous_target-011` ("Warp to somewhere."), `-019` ("Buy probes of any kind.") and `-023` ("Scan the other one."): vague targets are acted on, not asked about. Decide whether PR 5's inspection vocabulary covers "the other one" (a reference with no list behind it stays with PR 7).
2. `fog_hidden_target-003`, `-009`, `-020`, `-021`, `-022` and `unsupported_capability-019`: an action word is read as a command when the target is hidden or unnamed. A real wrong-target risk remains: "Scan Ghost" scans the current system. PR 4 did not fix it, because a general rule for unknown proper nouns would also refuse "Check status". PR 5 may need a rule for an unnamed target on an inspection verb.
3. `entity_before_verb` and `entity_after_verb` rows: the entity is found, but the classifier selects no intent (phrase coverage). These are PR 12 unless a row turns on target resolution.
4. `typo_misspelling` verb rows (misspelled command verbs such as "stauts", "landd", "warpp"): out of entity scope, still open. Their owner is decided in PR 8 (parser-error recovery).

## Gates and commands

Run from the worktree root, in this order:

1. While iterating: `npx tsc --noEmit` and only the test files you touched.
2. `npm run format` (writes files), then `npm run verify -- --base=origin/main` once. Fix every FAIL as one batch, then run verify once more. Read full logs in `artifacts/verify/<gate>.log`.
3. If only the `test` gate fails on timeouts, re-run `npm run test:coverage` and `npm run diff-coverage` alone, and say so in the PR.
4. `npm run build` and `npm run check:bundle`. The main chunk was at 244.7 KB gzipped against a 250 KB budget after PR 3, and PR 4 must have kept it (see the PR 4 outcome). Keep the headroom in mind.
5. `npm run format:check` **last**, after every step that writes files, including the handoff docs.

PR 5 changes the UI only if a component changes. If it touches `src/components/`, run the UI-only gates in CLAUDE.md. Otherwise there are no Playwright, Storybook or screenshots.

Do not run `pkill -f "vite preview"`. Kill preview servers by PID.

## Git and PR rules

- Commit only on `t3/starbot-v3`. Commit messages end with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Push to the same branch and update PR #203's description (`gh pr edit 203 --body-file`). The description order is: a natural-language summary, then a "Pull Request Explanation" (pseudocode, a Mermaid diagram, risks and gaps), then the `pr-audit-handoff` Code Review Bundle as the last section. Keep the PR 1 to PR 4 sections, and add a PR 5 section. End the description with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Never merge. Never mark the PR ready for review.

## Definition of done for PR 5

- Every PR 5 acceptance criterion above is met and tested, for systems, stars and bodies.
- Each carried-forward miss above is either fixed (its marker removed) or stated as deferred, with the reason.
- `npm run verify -- --base=origin/main` passes, or each failing gate is named and proven unrelated.
- Diff coverage is at least 85%.
- The handoff is updated with a "PR 5 outcome" section, and the next PR's handoff is written in the same format. The next PR is PR 6 (detailed probe status and history), and its plan section follows PR 5 in `starbot-second-phase-implementation-plan.md`.
