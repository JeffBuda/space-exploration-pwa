# StarBot parsing and command recognition

How one typed chat line becomes (or does not become) a confirmed engine action.
StarBot here is the Ship Co-Pilot chat: zero-model, deterministic, pure functions
of `(text, GameState)` plus injected clock/randomness at the session edge. No ML,
no network. The word list StarBot answers to is `docs/starbot/COMMANDS.md`.

## Flow

```mermaid
flowchart TD
  A["ChatTab onSend(text)"] --> B["useCopilotSession.run"]
  B --> C["submitCopilotInput(session, rawInput, state, nowMs, drawUnit, advisor, localTime)"]
  C --> D{"raw-input gates: matchFlourish · parseConfirmation (if pending) · matchGreeting · matchConfirmationRequest"}
  D -->|"none match"| E["referenceStep"]
  E --> F["matchExactCommand (whole line)"]
  F --> G["openElementAnswer (open element question)"]
  G --> H["resolveConversationReferences → ReferenceOutcome"]
  H --> I["runText(session, input, text, …)"]
  I --> J["planCompoundRequest → CompoundPlan | null"]
  J -->|"compound"| K["compoundStep"]
  J -->|"single"| L["normalizeCopilotInput → NormalizedInput"]
  L --> M{"speechAct ≠ COMMAND?"}
  M -->|"QUESTION/SUGGESTION/NEGATED_COMMAND/CONDITIONAL"| N["speechActStep → read-only answer or refusal"]
  M -->|"COMMAND"| O["parseCopilotCommand(normalized, state, contractOrder)"]
  O --> P["ParsedCopilotProposal | null"]
  P --> Q["getCopilotActionPolicy"]
  Q -->|"read-only"| R["answerNow"]
  Q -->|"execute-without-confirmation"| S["orderStep"]
  Q -->|"requires-confirmation"| T["PendingProposal (waits)"]
  T -->|"confirmPending: re-plan"| U["planCopilotCommand(command, liveState) → CopilotPlan"]
  R --> U
  S --> U
  U -->|"blocked = null"| V["CopilotStep.actions: GameAction[] → dispatch"]
  U -->|"blocked ≠ null"| W["failureText reply, nothing dispatched"]
```

The parser never dispatches. `planCopilotCommand` is re-run against live state at
execution time (`confirmPending`, `orderStep`, `answerNow` in
`src/lib/copilotRunSteps.ts`), so a proposal that went stale while pending is
refused, not forced. The host hook (`useCopilotSession.run` in
`src/hooks/useCopilotSession.ts`) is the only place `CopilotStep.actions` become
`dispatch(action)` calls.

## Pseudocode (exact names)

```ts
// src/lib/copilotSession.ts — session state machine, returns CopilotStep, no I/O
submitCopilotInput(session: CopilotSession, rawInput, state: GameState, nowMs,
                   drawUnit: () => number, advisor: CopilotAdvisor, localTime)
  : CopilotStep                                  // { session, actions, effect }
  input = rawInput.trim(); if (input === '') return idle(session)
  if (matchFlourish(input))      return say(flourishReply(...))          // small talk
  if (session.pending && parseConfirmation(input))                      // 'confirm' | 'cancel' | null
                                 return confirmPending(...) | cancelPending(...)
  if (matchGreeting(input))      return say(greetingReplyFor(...))
  if (matchConfirmationRequest(input)) return confirmationModeStep(...) // "disable confirmation"
  if (isCancelOfOpenChoice(input, session, state)) return say('Cancelled.')
  return autoConfirmed(session, referenceStep(session, input, state, nowMs, advisor), ...)

referenceStep(session, input, state, nowMs, advisor)                    // follow-ups first
  if (matchExactCommand(input) !== null)       return runText(..., input, input, ...)   // whole-line only
  if (openElementAnswer(input, session.context, state)) return runText(..., element, ...)
  outcome: ReferenceOutcome = resolveConversationReferences(input, session.context,
                                        session.pending?.summary ?? null, state)
  match outcome.kind: 'clarify' → ask · 'literal' → runText(input) · 'rewritten' → runText(outcome.text) + echo

runText(session, input, text, state, nowMs, advisor)
  compound = planCompoundRequest(text, state, nowMs)                    // src/lib/copilotCompound.ts
  if (compound) return compoundStep(...)
  normalized: NormalizedInput = normalizeCopilotInput(text)             // src/lib/copilotNormalization.ts
  onboarding = detectOnboardingCommand(text) !== null
  if (!onboarding && normalized.speechAct !== 'COMMAND' && normalized.speechAct !== 'UNKNOWN')
    return speechActStep(...)                                           // answered or refused, never proposed
  proposal = parseCopilotCommand(normalized.normalized, state, contractOrderOf(session, state))
  return parsedStep(session, input, text, proposal, false, state, nowMs, advisor)

// src/lib/shipCopilotParser.ts — first clause that parses wins
parseCopilotCommand(input, state, contractOrder = null): ParsedCopilotProposal | null
  for (typed of protectContractTitles(input).split(/[.!?;\n]+/))
    exact = matchExactCommand(typed)                                    // ExactMatch: command | rewrite | null
    if (exact?.kind === 'command') return proposalFromResolution(...)
    if (detectOnboardingCommand(clause))        return onboardingProposal(...)
    if (resolveProbeQuestion(clause))           return proposalFromResolution(...)
    if (resolveInspectionQuestion(clause, state)) return proposalFromResolution(...)
    if (contractProposalFor(clause, state, contractOrder)) return it
    proposal = parseClause(clause, state, contractOrder)
    if (proposal) return proposal
  return null

parseClause(clause, state, order)                                       // verb + classifier
  if (contractProposalFor(clause, state, order)) return it              // (checked twice overall)
  tokens   = tokenize(clause)             // stripPossessives, drop NOISE_TOKENS/FILLER_PHRASES
  hits: VerbHit[] = verbHits(tokens)      // VERBS from VERB_PHRASES, longest phrase first
  if (hits.length === 0) return null
  normalized  = normalizeCopilotInput(clause)                           // second normalization
  extracted   = extractCopilotEntities(normalized.normalized, state)    // EntityExtractionResult
  classification = classifyCopilotIntent(normalized, extracted, state)  // IntentClassification
  if (REFUSING_REASONS.has(classification.reason))
    return refusalProposal(clause, classification.clarification ?? '', state)
  verb = chooseVerb(hits, selectedKindOf(classification), isHesitantSpeechAct(normalized.speechAct))
  return verb ? buildProposal(clause, verb, tokens, state) : null

buildProposal(clause, verb, tokens, state)
  args = tokens.slice(verb.index + verb.length)                         // everything after the verb
  resolved = resolveCommand(verb.kind, args, tokens, state, verb.preferBody)
  return proposalFromResolution(clause, resolved, state)                // adds plan + re-extracted entities

parsedStep(...)                                                         // src/lib/copilotSession.ts
  policy = getCopilotActionPolicy(proposal, session.confirmations)      // CopilotActionPolicy
  if (proposal === null)                 return say(unparsedReply(...))
  if (command === null)                  return say(proposal.rejection)   // clarification-required
  if (policy === 'not-executable')       return say(failureText('blocked_by_game_state', ...))
  if (answersQuestion || policy === 'read-only' || isLocalInfoCommand(command)
      || isImmediatelyAnsweredContract(command)) return answerNow(...)    // planCopilotCommand here
  if (policy === 'execute-without-confirmation') return orderStep(...)    // planCopilotCommand here
  return propose(...)                                                   // stores PendingProposal{command, summary, maxCredits?}
```

## Stage notes

### 1. Normalization and speech acts — `normalizeCopilotInput(text): NormalizedInput`

`NormalizedInput = { original, normalized, speechAct, negated, conditional, interrogative }`,
`SpeechAct = 'COMMAND' | 'QUESTION' | 'SUGGESTION' | 'NEGATED_COMMAND' | 'CONDITIONAL' | 'UNKNOWN'`.

Text is trimmed, curly quotes straightened, lower-cased, whitespace collapsed.
Classification runs **before** stripping, in this priority (`classifySpeechAct`):
`CONDITIONAL_WORDS` (`if`, `unless`, `when`, `once`, …) → conditional;
`NEGATION_WORDS` (`not`, `never`, `no`, `don't`, …) → negated (with two carve-outs:
`no deadline|time limit` → `untimed`, and `mine|buy|sell|extract|purchase [n] no` where
`no` is Nobelium) → `NEGATED_COMMAND`; interrogative (`text.endsWith('?')` or an
`INTERROGATIVE_STARTERS` word first, except `REQUEST_OPENERS` like `can you`, or embedded
`whether`) → `QUESTION`; `SUGGESTION_WORDS` (`maybe`, `we should`, …) → `SUGGESTION`;
else `COMMAND`. Only then does `normalizeText` expand contractions
(`don't` → `do not`, so negation stays visible) and strip `FRAMES` wrappers
(`could you`, `please`, `i want to`, `let's`, …) from the front repeatedly and from
anywhere space-surrounded, plus trailing `.!?`.

Consequence: only `QUESTION` gets a second chance in the session (`speechActStep` →
`parseQuestion` → `isAnswerableNow`, which requires a read-only, unblocked, action-free
plan). Suggestions, negations and conditionals are replied to, never proposed.

### 2. Entities — `extractCopilotEntities(text, state): EntityExtractionResult`

`EntityExtractionResult = { entities: ExtractedEntity[], unresolvedMentions, ambiguities, choices: TargetChoice[] }`,
`EntityType = 'system' | 'body' | 'element' | 'quantity' | 'direction' | 'probe_tier'`.

`scanTokens` splits on `/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g`. Each non-noise,
non-verb token is resolved against all three scoped candidate lists at once
(`mentionScope`: `systemCandidates` = revealed systems only, `bodyCandidates` over
`reachableSystemIds`, `elementCandidates` = the 118 elements) via `resolveMention`:
every category is matched with `matchTarget`, and only hits at the strongest
`MatchVia` (`exact` < `prefix` < `typo`) survive. A tie across categories or candidates
becomes an `ambiguities` entry, never a priority guess. Direction/probe-tier words come
from alias tables (`aliasEntity`); a number (digits or `NUMBER_WORDS`) becomes a
`quantity` only within `QUANTITY_WINDOW = 3` tokens of an entity. `targetChoicesIn`
flags `X or Y` (nearest non-number word each side) as `choices`. Capitalized words that
match nothing land in `unresolvedMentions` (typed as `system`).

### 3. Intent classification — `classifyCopilotIntent(normalized, extracted, state): IntentClassification`

Catalog: `INTENTS: IntentDefinition[]` (`src/lib/copilotIntentCatalog.ts` plus contract,
phase, local, inspection, probe and exact sub-catalogs). Each `IntentDefinition` has a
stable `id: SemanticIntentId`, `examples` (with `{slot}` placeholders), `aliases`,
`requiredSlots`/`optionalSlots`, `readOnly`, `commandKind: CopilotCommand['kind']`,
optional `phaseHints`, `exactOnly`.

`rankIntents` drops `exactOnly` intents and intents whose `requiredSlots` are not all
present in `extracted` (`SLOT_ENTITY_TYPE` maps slot → `EntityType`), then scores every
remaining intent (`signalsFor`):

| signal                                                                                   | points |
| ---------------------------------------------------------------------------------------- | ------ |
| `example_pattern` — an example's non-slot words are a subsequence of the utterance words | 20     |
| `known_alias` — an alias's words are a subsequence                                       | 25     |
| `resolved_required_entity` — all required slots present                                  | 20     |
| `compatible_phase` — `state.gamePhase ∈ phaseHints`                                      | 15     |

Only candidates with a lexical signal (`example_pattern`/`known_alias`) survive; sorted by
score desc, then `intentId` asc. `decide`: top score `< MIN_SCORE (40)` → `low_confidence`;
lead `< MIN_LEAD_OVER_SECOND (10)` over the runner-up → `ambiguous`, unless exactly one tied
candidate's matched example covers all words (`coversAllWords`); no candidates → `no_match`.
`IntentClassification = { selected: IntentCandidate | null, candidates, needsClarification, clarification?, reason }`
with `reason: 'matched' | 'ambiguous' | 'target_choice' | 'low_confidence' | 'no_match' | 'unsafe_speech_act'`.

Safety filter: for hesitant speech acts (`isHesitantSpeechAct` = QUESTION / SUGGESTION /
NEGATED_COMMAND / CONDITIONAL) only `readOnly` intents are eligible; if a mutating intent
scored `≥ 40` and none was selected, the reason becomes `unsafe_speech_act`. Any extracted
`choices` forces `target_choice` with no selection. The session/parser refuse on
`REFUSING_REASONS = { 'unsafe_speech_act', 'ambiguous', 'target_choice' }`.

Note the classifier does **not** gate parsing by itself: `no_match`/`low_confidence` fall
through to `chooseVerb`'s first-hit fallback (below). Classification picks _which_ verb
when several are present; it does not create a command from nothing.

### 4. Verb selection — `verbHits(tokens)`, `chooseVerb(hits, selectedKind, hesitant)`

`VERBS` is `VERB_PHRASES` (`src/lib/copilotVocabulary.ts`, `[phrase, VerbKind][]`) sorted
longest-phrase-first (stable). `verbHits` scans left to right, non-overlapping, exact token
equality. `chooseVerb` returns the first hit whose `kind === selectedKindOf(classification)`
(`intentOfId(selected.intentId)?.commandKind`), setting `preferBody` when the kind is
`body_info`; with no selection (or no matching hit) it returns the first hit — restricted to
read-only kinds (`isReadOnlyKind`: every catalog intent for that kind is `readOnly`) when the
speech act is hesitant.

### 5. Argument resolution — `resolveCommand(kind, args, tokens, state, preferBody)`

`args` is everything after the verb hit (except `probe`, which re-reads all clause tokens).
Per-kind resolvers (`resolveMine`, `resolveTrade`, `resolveSystemCommand`, `resolveOrbit`,
`resolveWait`, `resolveProbe`, …) turn args into a `CopilotCommand` (union in
`src/lib/copilotTypes.ts`: `RouteCommand | InfoCommand | InspectCommand |
ProbeDetailCommand | FlightCommand | OnboardingCommand | ContractCommand`) or a `Failure`
(`{ error, ambiguity?, options? }`). Targets resolve via `resolveTarget` →
`matchTarget(query, candidates)` (`src/lib/copilotMatch.ts`): `normalizeKey` (lowercase,
drop `'s`, keep `[a-z0-9]`, cached) then stages in order — exact key → unique prefix
(prefix needs ≥ 2 letters to be tried, ≥ 3 to resolve alone; shorter or tied →
`ambiguous`) → `bestFuzzy` (Damerau-style `editDistance` with adjacent swap = 1;
`maxTypos`: 0 under 4 letters, 1 under 6, else 2; ties → `ambiguous`). Candidates are
always caller-scoped, so fuzzy matching cannot resolve to an unrevealed system/body.

`proposalFromResolution` then calls `planCopilotCommand(command, state)` and packs
`ParsedCopilotProposal = { command: CopilotCommand | null, clause, summary, rejection, note, entities, options }`
(`rejection = plan.blocked`; `note` is the typo auto-correction note; `entities` is a
_second_ `extractCopilotEntities(clause, state)` on the raw clause).

### 6. Planning and execution policy

`planCopilotCommand(command, state, nowMs?): CopilotPlan` (`src/lib/copilotPlanner.ts`)
routes by kind to `planRouteCommand` / `planInfoCommand` / `planInspectCommand` /
`planProbeDetail` / `planOnboardingCommand` / `planContractCommand` / `planFlightCommand`;
`CopilotPlan = { summary, blocked: string | null, actions: readonly GameAction[], effect, reply }`.

`getCopilotActionPolicy(proposal, confirmations): CopilotActionPolicy` decides the path:
`command === null` → `clarification-required`; `rejection !== null` → `not-executable`;
read-only (`isReadOnlyCommand`: catalog intents exist and _every_ one is `readOnly`) →
`read-only`; kind ∈ `DIRECT_CHANGE_KINDS` (`mine`, `select`, `deselect`, `undo`, `scan`,
`orbit`, `wait`, `roll`, `port`, `market`, `undock`, `contract_complete`, `clear_chat`) or
confirmations off → `execute-without-confirmation`; else `requires-confirmation` →
`PendingProposal`. Compound lines (`planCompoundRequest`, clauses from
`segmentRequest` in `src/lib/copilotClauses.ts`) answer read-only clauses at once and allow
at most one mutating proposal; any unreadable clause blocks it.

## Risks and gaps

Highest first. "Fail-open" = a non-command can become a mutation; "fail-closed" = a valid
command is refused/clarified (safe, annoying).

1. **Fail-open: speech-act lists are the only barrier for direct kinds.** `mine`, `scan`,
   `select`, `orbit`, `wait`, `port`, `market`, `undock`, … execute with no confirmation
   (`getCopilotActionPolicy`), so a missed negation/suggestion executes immediately (planner
   guard permitting). Concrete hole: `stop mining iron` — `stop` is in neither
   `NEGATION_WORDS` nor `SUGGESTION_WORDS`, so `normalizeCopilotInput` returns `COMMAND`;
   `stop` is only in `ARGUMENT_NOISE` (skipped by the entity extractor), not in
   `NOISE_TOKENS`, so `tokenize` keeps it, `verbHits` finds `mining` → `mine`, args
   `[iron]` resolve, and the order runs. Same shape:
   `avoid <verb>`, unlisted hedge words. Mitigations that exist: planner `blocked` check and
   the fact the reply names what ran — after the fact.
2. **Fail-closed brittleness of the same lists.** Any `not`/`no`/`never`/`when`/`once`/`after`
   anywhere (even in a subordinate clause about something else) flips the whole utterance to
   `NEGATED_COMMAND`/`CONDITIONAL`. Carve-outs cover only `no deadline` and Nobelium-as-object.
   Legitimate compound phrasing therefore often needs re-typing; `planCompoundRequest`'s
   per-clause `refusalFor` softens this only inside multi-clause lines.
3. **`UNKNOWN` speech act is dead.** `classifySpeechAct` never returns `'UNKNOWN'` (fallback
   is `COMMAND`), yet `runText` treats `UNKNOWN` like `COMMAND`. Fail-open default: anything
   unrecognised is a command candidate; safety rests entirely on verb/entity/planner checks.
4. **Two vocabularies that must agree by hand.** Recognition needs _both_ a `VERBS` phrase
   (`verbHits` exact match; a clause with no hit returns `null` before classification) and,
   for disambiguation, a catalog intent (`INTENTS`). A verb with no intent still executes via
   the `chooseVerb` first-hit fallback on `no_match`/`low_confidence`; an intent with no verb
   phrase is unreachable through `parseClause` (only via the hand-written pre-parsers:
   `detectOnboardingCommand`, `contractProposalFor`, `resolveProbeQuestion`,
   `resolveInspectionQuestion`, `matchExactCommand`). Catalog tests guard coverage, but adding
   a command means touching both lists plus planners.
5. **Misspelled verbs are not recognised.** `verbHits` is exact-token; fuzzy matching
   (`matchTarget`) applies only to target _arguments_. `stauts`, `landd`, `sel iron` →
   `null` → `unparsedReply` fallback. Known deferred gap (implementation plan, "Future work").
6. **Wrong-target arguments are silently ignored for no-arg verbs.** `resolveCommand`'s
   default branch returns `{ kind }` and drops `args`: `scan Ghost` scans the current system
   when `Ghost` is unknown (deferred gap; a general rule needs its own design so `status`
   style subjectless commands keep working).
7. **Fuzzy auto-correction is silent at execution time for direct kinds.** A typo within
   `maxTypos` of the _wrong_ in-scope entity resolves with only `ParsedCopilotProposal.note`;
   `mine`/`select` then run without a confirmation showing the correction. Ties are safe
   (`ambiguous`), near-misses are not. Prefix rules differ between parser (`matchTarget`,
   ≥3 letters) and extractor (`resolveElement` rejects <2-letter and 2-letter-prefix element
   hits), so the two entity views can disagree on the same word.
8. **Classifier scoring is shallow.** `matchesPhrase` is subsequence matching: word order
   matters, contiguity and extra words do not, and negation plays no part in scoring.
   `known_alias (25) + compatible_phase (15) = 40` meets `MIN_SCORE` with no entity evidence;
   entity points are flat (all required slots = 20 however many). A required slot missing from
   `SLOT_ENTITY_TYPE` is silently treated as satisfied (`type === undefined || present.has(type)`)
   — a catalog typo would waive a requirement. `optionalSlots` are never scored.
9. **Classification outcome is discarded.** `IntentCandidate.score`/`reasons` never reach
   `ParsedCopilotProposal` or the transcript (`describeProposal` records summary/rejection
   only). Why a verb was chosen — classifier pick vs first-hit fallback — is not auditable
   after the fact, which makes misroutes hard to diagnose from a chat log.
10. **Double normalization/extraction can diverge.** `runText` normalizes the whole line;
    `parseClause` re-normalizes the clause and extracts entities from the _normalized_ text,
    while `proposalFromResolution` re-extracts from the _raw_ clause (capitalization-sensitive
    `unresolvedMentions`). `isAnswerableNow` judges question targets from the raw-clause
    entities. Same words, two views.
11. **First-clause-wins in `parseCopilotCommand`.** It returns the first clause that parses
    (exact/onboarding/probe/inspection/contract/verb, in that order) and drops the rest.
    `runText`'s compound-first order covers most multi-command lines, but direct callers
    (`copilotAdviceStep`) get single-clause behaviour. Its splitter `/[.!?;\n]+/` also cuts
    decimals (`2.5`), unlike `segmentRequest`'s `SENTENCE_BREAK` lookahead; contract titles
    are protected beforehand (`protectContractTitles`), quantities are integers so impact is
    currently nil.
12. **`parseClause` runs `contractProposalFor` twice** (once in `parseCopilotCommand`, once
    inside `parseClause`) — harmless but pure waste, and a sign the pre-parser chain has grown
    by accretion rather than by one dispatch table keyed on intent.
13. **Read-only-ness is derived from the catalog, so it can flip by accretion.**
    `isReadOnlyCommand`/`isReadOnlyKind` require intents to exist _and_ all be `readOnly` for
    the kind. Adding one mutating intent for a kind silently makes that kind
    confirmation-required everywhere (fail-closed); a kind missing from the catalog is treated
    as mutating. Correct today (catalog tests pin it), fragile under casual edits.
14. **Pending proposals freeze the parse, not the world.** `PendingProposal` stores the
    resolved `CopilotCommand`; `confirmPending` re-plans it (and re-checks `maxCredits` via
    `spendLimitBreach`) against live state, but does not re-run entity/intent resolution.
    Target validity at confirm time depends entirely on each planner's `blocked` logic.
15. **Reference resolution is regex-phrase based.** `resolveConversationReferences` handles
    `that`/`again`/`the second one`/`the other one`/contract picks and `it`/`there` pronouns
    only when exactly one live antecedent fits (`liveEntities` from `ConversationContext`,
    scoped by phase/location in `liveOptions`); vague targets (`that planet`, `the closest
one`) clarify or refuse — fail-closed by design, still a coverage gap.
16. **Compound grammar is deliberately tiny** (`segmentRequest`): one `if` condition, and
    only the enough-energy condition is honoured (`isEnoughEnergyCondition`); `unless`, a
    second `if`, and quoted odd-quote lines are reported unsupported or kept whole. At most
    one mutating proposal per line; anything unreadable blocks it (fail-closed).
17. **Raw-input gates run before normalization.** `matchFlourish`, `matchGreeting` and
    `matchConfirmationRequest` in `submitCopilotInput` see un-normalized text, and
    `matchExactCommand` in `referenceStep` short-circuits reference resolution (it still
    passes through `runText`'s speech-act gate, and `exactOnly` intents are excluded from
    the classifier). Small, but three different "first reads" of the same line.

### Known deferred gaps (tracked in the implementation plan)

- Misspelled command verbs (`stauts`, `landd`) — see risk 5.
- Locator phrasing `Luna in Sol` (body-in-system word order) does not resolve; `Sol: Luna`
  and `sol-luna` do.
- Price drill-down (`what does iron cost at Sol?`) is not answered.
- Wrong target on an action verb (`scan Ghost`) — see risk 6.
- Vague targets (`that planet`, `the closest one`) — see risk 15.

## Invariants worth keeping

- Parsing is pure and deterministic given `(text, state, contractOrder)`; randomness enters
  only as the injected `drawUnit` for flourish flavour, the clock as injected `nowMs`.
- Entities can only resolve inside fog-of-war scope (revealed systems and their bodies,
  all elements); ties and choices refuse instead of guessing (`ambiguous`, `TargetChoice`,
  `REFUSING_REASONS`).
- Negation/conditional/question utterances can select read-only intents only, at both the
  session gate (`speechActStep`) and the classifier gate (`unsafe_speech_act`), and
  `chooseVerb` re-checks read-only-ness a third time.
- Nothing reaches the engine except `GameAction[]` from a fresh `planCopilotCommand`
  against live state at confirm/order time.
- Output speech safety is a separate concern: `speak()`/`SpokenText`
  (`src/playkit/sanitizer.ts`) sanitizes StarBot's replies for screen readers; it plays no
  part in input parsing.
