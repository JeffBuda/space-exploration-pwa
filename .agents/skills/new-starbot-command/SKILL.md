---
name: new-starbot-command
description: Add, rename or extend a text command of StarBot (the Ship Co-Pilot chat) in the Space Exploration PWA without regressing how existing sentences are parsed. Use when asked to teach StarBot a new command, phrase, alias or list, or to change what a typed line does.
---

# New StarBot command

StarBot is a deterministic, zero-model parser. A new word can change how _other_ sentences are read, because the verb finder, the intent classifier and the conversation memory all see every line. This skill is the safe path: pick the lane with the smallest blast radius, prove nothing else moved, and record the command in the reference.

Read first: the StarBot items (P-02, P-11, P-16, P-17) in `docs/implementation-punchlist.md` (the rules every change keeps) and `docs/starbot/COMMANDS.md` (everything StarBot understands today).

## How a line travels

`src/lib/copilotSession.ts` (`submitCopilotInput`) runs these gates in order, and the first that claims the line wins:

1. flourish (`chatFlourish`), a yes/no answer to a pending proposal, a greeting (`copilotGreeting`), the confirmation switch (`copilotConfirmationMode`);
2. follow-up references ("it", "the second one"), then `runText`: compound lines (`copilotCompound`), then the speech act (`copilotNormalization`). A question, suggestion, negation or condition may only be answered, never run;
3. `parseCopilotCommand` (`shipCopilotParser.ts`): the **whole-line table** (`copilotExactCommands`), onboarding questions, probe and inspection questions, the contract detector, then the verb finder (`VERB_PHRASES` in `copilotVocabulary`) with the intent classifier (`copilotIntentClassifier`) choosing among catalog intents (`copilotIntentCatalog`);
4. `planCopilotCommand` (`copilotPlanner`) gives the plan: reply, engine actions, blocked reason. `getCopilotActionPolicy` decides read / run at once / confirm. Only the plan's `actions` ever reach the engine.

## Step 0: take a baseline (always)

Before editing, run these and keep the result. They must be green, and green again at the end with **no change to the benchmark's known gaps**:

```bash
npx vitest run src/test/nlu src/test/starbot src/lib/copilotIntentCatalog.test.ts src/lib/shipCopilotParser.test.ts src/lib/copilotSession.test.ts
```

- `src/test/nlu` is the 500+ utterance benchmark. A row that stops passing is a **regression**: fix your change, never the row, and never add to `nluKnownGaps.ts` to hide it. A gap that starts passing fails as **stale**; remove its marker.
- `src/test/starbot/commandReference.test.ts` runs every phrase in `commandReference.ts` through the real parser and session, and fails if a verb phrase, a catalog intent or a whole-line phrase has no entry.

## Step 1: pick a lane

| The new input is…                                                                                | Lane                                | Blast radius                        |
| ------------------------------------------------------------------------------------------------ | ----------------------------------- | ----------------------------------- |
| a short common word or short noun that is a command only as the **whole line** (`time`, `route`) | **A. whole-line command**           | none: only that exact line changes  |
| another phrase for a command that already exists (`list cargo` for `cargo`)                      | **B. whole-line rewrite**           | none                                |
| a command that takes a **name, number or other argument** (`mine iron`, `wait 30 seconds`)       | **C. verb phrase + catalog intent** | every sentence containing the words |

Default to A or B. Use C only when the command needs an argument, and then follow the Lane C rules below. When in doubt, choose A and let a bare argument-less form be the command.

## Lane A: a new whole-line command

Edit these, in this order, and nothing else:

1. `src/lib/copilotTypes.ts`: add the `kind` to `InfoCommand` (a read of the ship) or `RouteCommand` (a read of the map).
2. `src/lib/copilotIntentCatalogContracts.ts`: add a `SemanticIntentId` for it.
3. `src/lib/copilotExactCommands.ts`: add an `EXACT_COMMANDS` entry (`id`, `command`, `readOnly`, `inputs`). The catalog intent is generated from it with `exactOnly: true`, so the classifier never ranks it and its words cannot steal another sentence. Phrases are compared after lower-casing and dropping punctuation, apostrophes and `the`/`my`/`a`/`please`, so list one spelling.
4. The planner: add the kind to `INFO_KINDS` or `ROUTE_KINDS` in `copilotPlanner.ts` and a `case` in `planInfoCommand` / `planRouteCommand` (TypeScript forces the switch). A read returns `readOnlyPlan(...)`. Put a planner longer than a few lines in its own file (`copilotChartPlanner.ts`, `copilotClockPlanner.ts` are the pattern).
5. Policy. A read needs nothing: `isReadOnlyCommand` follows the catalog's `readOnly`. A command that changes something (even only the chat) must be `readOnly: false` so a question, a negation or a condition can never run it; add it to `DIRECT_CHANGE_KINDS` in `copilotActionPolicy.ts` only if no "Proceed?" is wanted. A command the session itself performs (like `clear_chat`) is handled in `parsedStep` in `copilotSession.ts`; it must also be refused inside a compound line (`decideChange` in `copilotCompound.ts`).
6. Anything that needs the clock takes the injected `nowMs` (`planCopilotCommand(command, state, nowMs)`); the hook supplies the real time and tests supply a fixed one. A planner never reads `Date.now()`, `Math.random` or storage itself.
7. `src/lib/copilotIntentCatalog.test.ts`: add the new intent id to `READ_ONLY_IDS` or `MUTATING_IDS`.
8. Reference and tests: see Step 2.

## Lane B: a rewrite

Add an `EXACT_REWRITES` entry in `copilotExactCommands.ts` (`rewrite` is the existing canonical text, for example `'cargo'`). The line is replaced by it and then read by the normal pipeline, so the alias can never behave differently from the original. Then Step 2.

## Lane C: a verb phrase and an intent (arguments)

Only when the command needs an argument. The traps, all of which have bitten before:

- `VERB_PHRASES` finds **the first verb anywhere** in a clause, longest phrase first. A new one-word verb such as `time` or `route` fires inside sentences that used to mean something else. Prefer a multi-word phrase.
- The classifier matches an alias or example as a **word subsequence** and scores it (alias 25, example 20, entity 20, phase 15; a pick needs 40 and a lead of 10). A common word as an alias creates ties with existing intents and turns a working line into "Did you mean…?". Never use a bare common word as an alias; give no alias at all if the phrase is already a verb.
- A verb phrase shared by a read and an order (`route` is also `select`) must be resolved by arguments in `resolveCommand`, never by the verb alone.
- A verb that takes an argument must refuse stray words (`FILE_SAVE_REFUSAL` is the pattern): `clear cargo` must not clear anything.
- Every arguments-taking kind joins `TARGETED_KINDS` in `copilotReadOnly.ts` if its argument is a named system, body or element.
- Add the catalog intent in the right data file, give it `phaseHints` only for screens where it is plausible, and add negative rows to the benchmark (question, negation, condition, missing target).

After any Lane C change, run the whole of Step 0 and read every changed row.

## Step 2: record it (always)

1. Add the phrases to the matching entry in `src/test/starbot/reference*.ts`. Entries are pipe-separated table rows parsed by `parseReferenceTable` (`referenceParse.ts` lists the columns: group, name, policy, scenario, intentId, engine, expects, after, replyIncludes, result, inputs); a new command is a new row — engine actions comma-separated, phrases semicolon-separated, `expects` a JSON object or empty for a chat-only line, empty optional fields left blank, and backticks in `result` escaped as `` \` `` because the table sits in a template string. Pick the `scenario` in which the command really runs, so the test proves the engine action. Put a phrase you wanted but did not get working in `UNSUPPORTED_PHRASES` instead of hiding it.
2. Regenerate the doc: `UPDATE_STARBOT_COMMANDS=1 npx vitest run src/test/starbot/commandReference.test.ts`, then read the diff of `docs/starbot/COMMANDS.md`. It must hold only your command.
3. Add behavior tests next to the code (`copilotUtilityCommands.test.ts` is the model): what it replies, that a question/negation/condition does not run it, that the sentences around it read as before, and fog of war for anything that lists the map.
4. Add benchmark rows to `src/test/nlu/corpus*.ts` only for new risky phrasings. Never edit an existing row to make it pass.

## Rules that never bend

- The engine is the only source of truth. StarBot never mutates state: its only output is a plan whose `actions` the reducer runs. No second execution path, no second catalog, no second entity resolver.
- Fog of war: list only what `buildKnownMapView` / the scanned and revealed state shows. A reply never names an unrevealed system, body, resource, contract or probe finding.
- Read-only means read-only: no pending proposal, no action, no effect.
- A question is answered, a suggestion, negation or condition never runs an order.
- Keep replies short, friendly and honest. Never claim a clipboard write or an order succeeded before it did.
- No new runtime dependency and no LLM.

## Done

- Step 0's command is green and the benchmark's `knownGap` list is unchanged (or only shorter).
- `npx tsc --noEmit` and the test files you touched pass while iterating; run `npm run verify` once at the end (see `CLAUDE.md`).
- `docs/starbot/COMMANDS.md` is regenerated and in the diff.
