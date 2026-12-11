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

## PR 5 outcome (done on this branch, on top of `7c81522`)

Scope was plan PR 5: read-only inspection of systems, stars and bodies, with fog of war and no confirmation. Nothing mutates state. The engine is unchanged.

Facts checked against the engine before the design:

- A system is visited when `isDiscovered` is set on arrival (`markSystemVisited`). `revealedNodeIds` says the system is known, and its bodies are known with it (see decision 1). The map shows bodies for the ship's current system only (`App.tsx`).
- `bodyCount` equals `universeBodies[system].length` for every generated system, so a revealed system's body count is the same whether or not the ship has visited it.
- Minerals: `minableElements` are real only after the body is scanned (`scannedBodyIds`). `resourceHints` are the pre-scan spectral clues, shown for a visited system.
- The market (`getPortMarket`) quotes all 118 elements at every spaceport, with no stock limit. "For sale" means the port's quotes, not the system's resources. The market screen flags the ones new to the Codex.
- Jobs: `getAvailableContractsForPort` is the only fog-filtered list. It drops a job to an unrevealed destination and a job already held.
- A base is `StarNode.hasSpaceport`. A star is a system: the model has one star per system, so the card shows "Stars: 1".

Decisions (each one is a behavior change to review):

1. **Revealed systems are known (revised after review).** A body is matched, listed and described in any revealed system, visited or not, at the owner's request. `reachableSystemIds` lists the ship's system, then the other revealed systems. Before this revision the scope was "revealed and visited"; that is reverted. Minerals, spectral hints, the market and the jobs still need a visit (decision 6). An unrevealed system and its bodies are still never named.
2. **Body count and unknown details (revised).** The telemetry card shows the body count ("Bodies: 2") for every revealed system. Details that need a visit read "Unknown until you visit": minerals, spectral hints, the market and the jobs. The "charted / generated" split is removed. The engine generates every body up front, so `bodyCount` is the count the player would see once visited.
3. **Question forms.** A question is recognized by its shape, the way onboarding questions are (`copilotInspectionParser.ts`), before the verb table. The forms: "What's at / in X?", "What's here?", "What do we know about X?", "Is there a space base (here / at X)?", "Is there a spaceport at X?" (a base question, not a dock), "What planets / moons / bodies are here / in X?", "What contracts / jobs are available here / at X?", "What elements are for sale (here / at X)?". "Tell me about X" stays on the `info` verb, which now resolves bodies too.
4. **Unknown names in questions.** A question whose name is not on the charts falls through to the ordinary parser (so "What's in my cargo hold?" stays the cargo report). A question that reaches the session and fails as a question gets "I can't answer that one yet" (no name is echoed). A question with an ambiguous name now asks "Which one?" instead of that line: `questionReply` in `copilotSpeechReplies.ts` returns the clarification when the proposal has options. This is the only change to existing reply logic.
5. **Locators.** A body is named by its real id (`sol-luna`), by its name ("Luna"), or as the system and the body with a colon or space ("What's at Sol: Luna?" becomes `sol luna`, which normalizes to the id). "Luna in Sol" is not supported (deferred, see below).
6. **Market and jobs need a visit.** A port the ship has not visited shows the base as present, with its market and jobs "Unknown until you visit". Replies say the same, for example "The jobs at Tesla are unknown until you visit Tesla." Trading stays in the market screen (`port`, then `market`).
7. **Minerals.** The overview lists the minerals of scanned bodies only. "None scanned yet" otherwise.

What changed:

- `src/lib/copilotTypes.ts`: `InspectAspect` (`planets`, `base`, `contracts`, `market`), `InspectCommand` (`inspect` with a system id and an aspect, and `inspect_body` with a body id). Both are added to `CopilotCommand`.
- `src/lib/copilotInspectionIntents.ts` (new, data only): five read-only catalog intents. `copilotIntentCatalog.ts` merges them into `INTENTS`, so `isReadOnlyCommand` and the classifier see them. Kept out of the catalog file to stay under the 350-line budget.
- `src/lib/copilotInspectionParser.ts` (new): the question patterns, the subject resolution through `systemCandidates` and `bodyCandidates`, and `resolveInfo` (the system-or-body overview used by the `info` verb and by "What's at X?").
- `src/lib/copilotInspectPlanner.ts` (new): `planInspectCommand`, one small function per aspect, and `systemOverviewRows`, which the telemetry card also uses.
- `src/lib/copilotRoutePlanner.ts`: `planInfo` uses `systemOverviewRows`. The "From here" row is unchanged.
- `src/lib/copilotPlanner.ts`, `src/lib/copilotReadOnly.ts`: the new kinds are routed and treated as targeted read-only commands.
- `src/lib/copilotTargetReply.ts`: `resolveTarget` moved here from `shipCopilotParser.ts` (one resolver, used by the parser and the question module). `KNOWN_BODY_LABELS` for body errors (renamed from `CHARTED_BODY_LABELS` in the revision), which do not say "here".
- `src/lib/shipCopilotParser.ts`: `proposalFromResolution` shared by verbs and questions; the `info` verb resolves bodies; orbit "elsewhere" uses the revealed systems; questions are tried before the verb table.
- `src/lib/copilotIntentCatalog.ts` and its test: the merge, and the new kinds and ids in the known lists.
- `src/lib/copilotSpeechReplies.ts`: `questionReply` returns the clarification for an ambiguous question.
- `src/lib/copilotConversation.ts`: remembered bodies count in every revealed system (`reachableSystemIds`).
- Tests: `src/lib/copilotInspection.test.ts` (new, 27 tests: the overview counts and the body count of a revealed system, the unknown details of an unvisited system, minerals after a scan, the locator forms, body inspection and its unknowns, bases, jobs with the authoritative board and the fog filter, the market count, planets, the fall-through, the ambiguity, and read-only sessions). `src/lib/shipCopilotParser.test.ts`: the telemetry card rows changed (Stars, body count, minerals, spectral hints). The Tesla fixture has no body list, so its body count reads 0 there.
- Corpus (`src/test/nlu/`): 9 rows appended to `question_with_command_verb` and 4 to `fog_hidden_target`. Existing ids did not move. The category count stays at 20. No marker was removed or added, because no known-gap row changed status.

Carried-forward misses (from PR 4), each decided:

| Row(s)                                                                                                                                            | Decision        | Why                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambiguous_target-011` ("Warp to somewhere."), `-019` ("Buy probes of any kind.")                                                                 | Stays, deferred | A vague target has no name to resolve. Owner: PR 8 (parser-error recovery).                                                                                                                                                                               |
| `ambiguous_target-023` ("Scan the other one.")                                                                                                    | Stays, deferred | "The other one" needs the list from the last reply. Owner: PR 7 (suggestions and follow-ups).                                                                                                                                                             |
| `fog_hidden_target-003` ("Scan Ghost"), `-009` ("Warp to Ghost"), `-020`, `-021`, `-022`, `unsupported_capability-019` ("Scan the whole galaxy.") | Stays, deferred | The wrong-target risk is on action verbs (scan, warp, go to), not on inspection verbs. An inspection name that is unknown never reaches a scan. A rule for an unnamed target on action verbs would also refuse lines such as "Check status". Owner: PR 8. |
| `entity_before_verb`, `entity_after_verb`                                                                                                         | Stays, PR 12    | Unchanged.                                                                                                                                                                                                                                                |
| `typo_misspelling` verb rows                                                                                                                      | Stays, PR 8     | Unchanged.                                                                                                                                                                                                                                                |

Known gaps this PR leaves open (not fixed, deferred):

- "Luna in Sol" locator (only the id, the name and "system body" are supported).
- A price drill-down ("What does iron cost here?"). The market reply counts quotes only.
- A "Scan Ghost" style wrong target on an action verb (above).

Gates:

- `npm run format`: PASS.
- `npm run verify -- --base=origin/main` (final run, on the finished tree): format, typecheck, knip, knip:prod, depcruise, guards and lint PASS (depcruise: no violations in 875 modules). `test` FAIL on timeouts. Diff-coverage SKIPPED by verify (it needs a passing test gate).
- The `test` failure is the machine flake in `verify-flakes-on-this-machine`. On this branch, 28 to 36 tests failed in 18 files under load in the verify runs, and 18 failed in 13 files when `test:coverage` ran alone. The same test files fail on a clean `origin/main` in a detached worktree (12 failures in 9 files, the same family: `App.probes`, `App.wipToggle`, `Codex`, `ElementCodex`, `StarMapCanvas.zoom`, `usePersistentGame.saveRate`, `endgameSimulation`, `gameStateMachine.properties.*`). No failing file imports the copilot code. The failing names change from run to run, which is the timing pattern.
- `coverage/lcov.info` was not written by the failed run, so `npm run diff-coverage` could not run. Instead `npx vitest run src/lib src/test/nlu --coverage` (all 1221 copilot and NLU tests pass) wrote the report, and `scripts/diff-coverage.mjs` reports 98.3% (238 of 242 changed executable lines) against `origin/main`. The three new modules are fully covered in that report (`copilotInspectPlanner.ts` 78 of 78, `copilotInspectionParser.ts` 33 of 33, `copilotInspectionIntents.ts` 1 of 1). The four uncovered lines are `copilotSession.ts` 359-360 and `copilotSpeechReplies.ts` 48, both older than PR 5, and `copilotTargetReply.ts` 54: the `missing` text of `CHARTED_BODY_LABELS`, which `resolveInfo` never reaches (it calls the body labels only after a body matched). The interface requires the method, so it stays.
- `npm run build` and `npm run check:bundle`: PASS. The main chunk is 247.1 KB gzipped against a 250 KB budget (244.7 KB after PR 3). That leaves 2.9 KB of headroom for PR 6.
- `npm run format:check`: run last.

Tests passing: `src/lib` and `src/test/nlu` (70 files, 1221 tests, 1 skipped), `src/lib/copilotInspection.test.ts` (27), `src/lib/shipCopilotFogOfWar.test.ts` and `src/lib/copilotEntityResolution.test.ts` (unchanged, green).
