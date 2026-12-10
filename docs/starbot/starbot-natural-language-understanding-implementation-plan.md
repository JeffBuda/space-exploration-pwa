# StarBot Natural-Language Understanding Upgrade

## Prioritized, agent-session implementation plan

This plan upgrades StarBot's deterministic English understanding without
adding an LLM, model download, network dependency, or runtime
nondeterminism.

**Implementation strategy:** one prompt = one coding-agent session = one
focused PR. Run the prompts in order. Each agent must inspect the
current repository before editing, preserve existing behavior, add
tests, run the relevant checks, and report changed files and results.

---

## Project orientation: read this before coding

### Architectural facts

The current implementation is **not** under `src/starbot/`. That
directory is planned for a later W9 organizational migration. Today,
StarBot lives primarily in:

- `src/lib/shipCopilotParser.ts` --- deterministic free-text parsing
  and target resolution.
- `src/lib/copilotVocabulary.ts` --- filler/noise terms, approximately
  46 verb aliases, directions, probe vocabulary,
  confirmation/cancellation words, limits.
- `src/lib/copilotMatch.ts` --- exact, prefix, and bounded Levenshtein
  target matching.
- `src/lib/copilotOnboardingIntents.ts` --- regex-based detection of
  win, identity, location, and how-to questions.
- `src/lib/copilotPlanner.ts` --- routes canonical commands to
  planners.
- `src/lib/copilotPlanSupport.ts` --- plan helpers and reducer-preview
  execution.
- `src/lib/copilotFlightPlanner.ts` --- warp, abort, scan, orbit,
  land, takeoff, mine, trade, and probe planning.
- `src/lib/copilotRoutePlanner.ts` --- route editing, route
  information, and telemetry.
- `src/lib/copilotInfoPlanner.ts` --- status, where, cargo, probes,
  energy, codex, goals, help, and transcript export.
- `src/lib/copilotOnboardingPlanner.ts` --- read-only onboarding
  answers.
- `src/lib/copilotSession.ts` --- pure session state machine,
  transcript history, pending proposal, confirmation/cancellation.
- `src/hooks/useCopilotSession.ts` --- React adapter; sends parsed
  actions to the engine through injected `dispatch(GameAction)`.
- `src/components/layout/drawer/ChatTab.tsx` --- thin presentational
  UI; should remain thin.

The existing dependency flow is:

```text
ChatTab
  -> useCopilotSession(state, dispatch)
    -> copilotSession (pure session FSM)
      -> shipCopilotParser (pure deterministic parsing)
        -> copilotMatch (target matching)
        -> copilotVocabulary / copilotOnboardingIntents
      -> copilotPlanner
        -> specialized planners
          -> gameReducer preview on a copy
    -> hook dispatches approved GameAction values
```

### Non-negotiable safety and architecture constraints

1.  **The game engine remains the sole source of truth.** The AI/chat
    layer must never mutate game state directly.
2.  Parsing and interpretation modules must remain pure wherever
    possible: no React, DOM, browser APIs, network calls, timers,
    randomness, or hidden global state.
3.  The existing planner and reducer-preview path remains authoritative.
    A parsed intent is not proof that an action is legal.
4.  Preserve current fog-of-war boundaries: system candidates must
    remain limited to `revealedNodeIds`; body candidates must retain
    existing current-system/known-system scoping. Never resolve hidden
    entities.
5.  Preserve current phase guards, resource checks, route locks, and
    reducer validation.
6.  Preserve confirmation for mutating commands and immediate responses
    for read-only commands. Confirmation must continue to re-plan
    against the live state before dispatch.
7.  Never convert negated, hypothetical, conditional, advisory, or
    merely interrogative language into an executable mutation without
    the appropriate interpretation/confirmation.
8.  Ambiguous targets or intents should produce a clarification, not a
    guess.
9.  Keep the current public API stable unless a prompt explicitly
    requires a carefully justified additive change. Avoid broad renames
    or moving files into `src/starbot/` as part of these PRs.
10. Do not add a generative model or external service. The intended
    solution is a compact deterministic NLU pipeline: normalization,
    phrase/pattern matching, entity extraction, intent ranking, context
    resolution, and deterministic response templates.

### Existing parser behavior to understand before changing it

Current `parseCopilotCommand(input, state)` broadly:

1.  Splits input on `[.!?;\n]+`.
2.  Checks each clause with `detectOnboardingCommand`.
3.  Tokenizes, strips filler/noise tokens, and finds the first matching
    verb phrase (longest phrase at a given token position).
4.  Treats tokens after the matched verb as arguments.
5.  Resolves command-specific arguments and targets.
6.  Calls `planCopilotCommand` to validate/preview the command.
7.  Returns a proposal, rejection, or `null`.

Target matching currently follows exact -\> prefix (minimum two
characters) -\> bounded typo/fuzzy matching. Existing target matching is
useful and should be reused rather than replaced casually.

Important existing command-to-engine mappings include:

---

Canonical intent/command Existing engine behavior

---

`select <system>` `PLOT_ROUTE_NODE`

`deselect <system>` / `undo` Rebuild route using `CLEAR_ROUTE`
and `PLOT_ROUTE_NODE`

`save_route` / `clear_route` Route planner actions

`info <system>` Read-only telemetry card

`status`, `where`, `cargo`, Read-only planner replies
`probes`, `energy`, `codex`,  
`goals`, `help`

`warp` `ENGAGE_WARP`

`abort` `CANCEL_HOP` or `ABORT_LANDING`,
depending on phase

`scan` System scan or orbital scan
behavior, depending on phase

`orbit <body>` `SELECT_BODY`

`land`, `takeoff`, `mine <element>` Existing flight planner actions

`port`, `market`, `buy`, `sell`, Existing flight planner actions
`probe`
-----------------------------------------------------------------------

Do not duplicate these rules in a second engine-facing implementation.
Convert recognized language into the existing canonical command types
and delegate to existing planners.

---

# PR 1 --- Normalize natural English without changing command semantics

**Priority:** 1 --- foundational, low risk, immediate UX improvement.

### Agent prompt

You are implementing PR 1 of the StarBot natural-language-understanding
upgrade. Work only on English normalization and speech-act safety. Do
not implement the full intent catalog, entity extraction, scoring, or
conversational memory in this PR.

First inspect the repository and read the current implementations and
tests for:

- `src/lib/shipCopilotParser.ts`
- `src/lib/copilotVocabulary.ts`
- `src/lib/copilotOnboardingIntents.ts`
- `src/lib/copilotSession.ts`
- `src/lib/shipCopilotParser.test.ts`
- `src/lib/copilotOnboarding.test.ts`
- Any relevant shared types and test fixtures.

Do not assume file contents match this plan exactly; verify the current
code.

### Goals

1.  Add a pure normalization layer that handles common conversational
    framing while preserving the actual action, target, quantity, and
    constraints.
2.  Add speech-act detection sufficient to distinguish direct commands
    from questions, suggestions, negations, and conditionals.
3.  Integrate normalization before the existing parser in the narrowest
    safe way.
4.  Preserve existing command behavior and public API wherever possible.

### Suggested types

Adapt names and locations to the existing conventions:

```ts
export type SpeechAct =
  'COMMAND' | 'QUESTION' | 'SUGGESTION' | 'NEGATED_COMMAND' | 'CONDITIONAL' | 'UNKNOWN';

export interface NormalizedInput {
  original: string;
  normalized: string;
  speechAct: SpeechAct;
  negated: boolean;
  conditional: boolean;
  interrogative: boolean;
}
```

### Example normalization

```ts
const cases = [
  ["I'd like to go to Mars", 'go to Mars'],
  ['Could we travel to Mars?', 'travel to Mars'],
  ['Can you take me to Mars?', 'take me to Mars'],
  ['I want to mine iron', 'mine iron'],
  ["Let's scan the system", 'scan the system'],
  ['Would you mind scanning?', 'scan'],
  ['Please go ahead and scan', 'scan'],
];
```

These are examples, not a requirement to blindly strip every matching
phrase. Normalize contractions and polite framing carefully. Preserve
meaningful words.

### Safety examples

These must NOT become executable `scan` commands:

```text
Don't scan.
Can I scan?
Should I scan?
If we scan, what happens?
I don't want to scan.
Maybe we should scan
```

**Critical:** never remove negation words as generic noise tokens.
Review `NOISE_TOKENS`, `FILLER_PHRASES`, and `ARGUMENT_NOISE` for
dangerous overlaps.

### Integration guidance

- Keep normalization in a small pure module, for example
  `src/lib/copilotNormalization.ts`, unless repository conventions
  suggest another location.
- Prefer returning metadata alongside normalized text rather than
  losing the original utterance.
- Do not let normalization itself dispatch actions.
- Existing planner validation remains mandatory.
- If a speech act is not safe for mutation, return a read-only answer,
  clarification, or explicit non-executable rejection. Do not route it
  through a mutation proposal as though it were a direct command.

### Tests required

Add table-driven tests for: - Polite requests and contractions. - Common
indirect commands. - Question detection. - Suggestions. - Negation in
different positions. - Conditional phrases. - Punctuation and
capitalization. - Ensuring normalization never changes a negated command
into a positive command. - Regression tests for all existing parser
fixtures.

### Acceptance criteria

- Existing supported commands continue to work.
- Natural framing such as "Could you please take me to Mars?" is
  recognized as the equivalent of the existing destination/route
  intent once later PRs add that intent.
- "Don't scan" never proposes a scan mutation.
- No planner, reducer, or engine code is changed.
- All relevant tests, lint, and type checks pass.

Deliver a concise PR summary, changed-file list, test results, and any
unresolved edge cases.

---

# PR 2 --- Create a structured semantic intent catalog

**Priority:** 2 --- creates a maintainable source of natural-language
coverage.

### Agent prompt

Implement PR 2: replace the idea that a vocabulary is merely a list of
command verbs with a structured, testable catalog of semantic intents
and example utterances.

Inspect the current `copilotVocabulary.ts`, parser, command types,
planners, and tests before editing. Keep the current parser operational
during this change.

### Goals

1.  Define semantic intent IDs separately from raw command verbs.
2.  Give each intent natural-language examples, aliases, entity slots,
    and optional phase/context hints.
3.  Map every supported intent to an existing canonical command kind or
    read-only query.
4.  Avoid duplicating planner rules or engine action mappings.
5.  Make the catalog easy to extend and test.

### Suggested model

Adapt to existing types:

```ts
export type SemanticIntentId =
  | 'navigate_to'
  | 'inspect_location'
  | 'check_status'
  | 'check_location'
  | 'check_cargo'
  | 'check_energy'
  | 'check_probes'
  | 'check_objectives'
  | 'scan_current_area'
  | 'orbit_body'
  | 'land_on_body'
  | 'take_off'
  | 'mine_element'
  | 'enter_spaceport'
  | 'enter_market'
  | 'buy_resource'
  | 'sell_resource'
  | 'buy_probes'
  | 'launch_probe'
  | 'engage_warp'
  | 'abort_current_action'
  | 'route_undo'
  | 'route_clear'
  | 'route_save';

export interface IntentDefinition {
  id: SemanticIntentId;
  examples: readonly string[];
  aliases: readonly string[];
  requiredSlots?: readonly string[];
  optionalSlots?: readonly string[];
  readOnly: boolean;
  commandKind: string; // Replace with the narrowest existing canonical type.
  phaseHints?: readonly string[];
}
```

Use a discriminated union or exact existing command types if that is
cleaner than the illustrative `string` type above.

### Example catalog entries

```ts
const INTENTS: readonly IntentDefinition[] = [
  {
    id: 'navigate_to',
    examples: [
      'go to {destination}',
      'head to {destination}',
      'travel to {destination}',
      'fly to {destination}',
      'take me to {destination}',
      "I'd like to visit {destination}",
      "let's make {destination} our next stop",
      'can we head over to {destination}',
    ],
    aliases: ['navigate', 'travel', 'visit', 'head over'],
    requiredSlots: ['destination'],
    readOnly: false,
    commandKind: 'select',
  },
  {
    id: 'inspect_location',
    examples: [
      'tell me about {location}',
      'what is at {location}',
      'show me information about {location}',
      'what do we know about {location}',
      'how far away is {location}',
      'is there a spaceport at {location}',
    ],
    aliases: ['inspect', 'look up', 'learn about', 'check out'],
    requiredSlots: ['location'],
    readOnly: true,
    commandKind: 'info',
  },
  {
    id: 'check_energy',
    examples: [
      'how much energy do I have',
      'check my energy',
      'what are my energy levels',
      'do I have enough energy',
      'am I low on energy',
    ],
    aliases: ['energy', 'power', 'charge'],
    readOnly: true,
    commandKind: 'energy',
  },
];
```

These examples are starting points. Verify every `commandKind` against
the actual command union and planners. Do not invent unsupported game
capabilities such as refueling if the engine does not support them.

### Catalog design requirements

- Separate intent identity from surface wording.
- Support multiple examples per intent.
- Support entity placeholders such as `{destination}`, `{body}`,
  `{element}`, `{quantity}`, `{direction}`, and `{tier}`.
- Mark read-only versus mutating intents.
- Include phase hints only as ranking/context signals; planners remain
  authoritative.
- Keep onboarding questions compatible with the existing onboarding
  planner.
- Avoid giant regexes embedded in one file. Keep data declarative and
  matching logic elsewhere.
- Do not treat every alias as a command if it can have multiple
  meanings.

### Tests required

- Catalog IDs are unique.
- Every mapped command kind is valid.
- Every intent has at least one example.
- Required slots are declared for parameterized intents.
- Existing canonical commands remain represented.
- Read-only and mutating intents are correctly classified.
- Ambiguous phrases such as "check out Mars" are not forced to a
  single intent without context.

### Acceptance criteria

The catalog becomes the central source for natural-language examples and
intent metadata. Existing command resolution and planner code remains
the source of truth for actual game behavior.

---

# PR 3 --- Extract entities independently of verb position

**Priority:** 3 --- major improvement to flexible sentence structure.

### Agent prompt

Implement PR 3: independent entity extraction for StarBot. The current
parser generally finds a verb and treats the remaining tokens after it
as arguments. This fails for natural sentences where the entity appears
before or in a different grammatical position from the action.

Inspect `shipCopilotParser.ts`, `copilotMatch.ts`,
`copilotVocabulary.ts`, game-state candidate helpers, and all parser
tests.

### Goals

Extract known game entities independently from intent recognition, while
preserving all existing fog-of-war and scope restrictions.

### Suggested types

```ts
export type EntityType = 'system' | 'body' | 'element' | 'quantity' | 'direction' | 'probe_tier';

export interface ExtractedEntity {
  type: EntityType;
  rawText: string;
  normalizedText: string;
  value: string | number;
  canonicalId?: string;
  start: number;
  end: number;
  confidence: number;
  matchedBy: 'exact' | 'prefix' | 'fuzzy' | 'alias' | 'number';
}

export interface EntityExtractionResult {
  entities: ExtractedEntity[];
  unresolvedMentions: Array<{
    type: EntityType;
    rawText: string;
    start: number;
    end: number;
  }>;
  ambiguities: Array<{
    type: EntityType;
    rawText: string;
    candidateIds: string[];
  }>;
}
```

Adapt these definitions to project conventions. Avoid redundant or
untrusted `confidence` fields if the existing match result already
provides enough information.

### Examples

All of these should identify the same destination entity:

```text
I want to visit Mars.
Mars is where I want to go.
I'd like to make Mars my next stop.
Can we make Mars our next destination?
Let's head over to Mars.
```

Expected extracted entity (illustrative):

```ts
{
  type: "system",
  rawText: "Mars",
  normalizedText: "mars",
  value: "system-id-for-mars",
  canonicalId: "system-id-for-mars",
  matchedBy: "exact"
}
```

Other examples:

```text
Mine five units of iron.
Buy 12 recon probes.
Launch a survey probe northeast.
Sell all my carbon.
Orbit the red planet.
```

Do not implement unsupported "all" quantities as arbitrary numeric
values. Represent them as a distinct quantity mode only if the command
model can safely support it; otherwise ask for clarification.

### Reuse existing target matching

- Reuse `matchTarget` from `copilotMatch.ts`.
- Reuse existing system/body/element candidate construction where
  possible.
- Systems remain limited to `revealedNodeIds`.
- Bodies retain the existing current-system-first and revealed-system
  scope.
- Do not match hidden systems or bodies, even if the player guesses
  their names.
- Element matching should reuse the existing periodic-table candidate
  list.
- Direction and probe-tier matching should reuse existing vocabulary.

### Important ambiguity rules

- If a name exists in more than one entity category, use intent and
  game phase to scope candidates; otherwise ask which one.
- Do not silently choose between multiple matching systems.
- Do not let a fuzzy match override an exact match.
- Do not extract a quantity from unrelated numbers such as "system 5"
  unless the context supports it.
- Preserve source spans so future diagnostics can explain what was
  recognized.

### Integration

This PR should add a pure entity extraction module, for example
`src/lib/copilotEntityExtractor.ts`. It should not dispatch commands or
call planners. Keep it independently testable.

### Tests required

- Entity extraction with entity before and after action wording.
- System/body/element/quantity/direction/probe-tier extraction.
- Exact, prefix, typo, ambiguous, and missing matches.
- Hidden-system and hidden-body protection.
- Multiple entities in one utterance.
- Numbers that are not quantities.
- Regression tests for existing target resolution.

### Acceptance criteria

Entity extraction works independently of verb matching and does not
weaken any information-disclosure or fog-of-war boundary.

---

# PR 4 --- Add ranked intent classification and ambiguity handling

**Priority:** 4 --- replaces first-verb-wins with a more robust decision
process.

### Agent prompt

Implement PR 4: a deterministic, explainable intent classifier that
ranks plausible interpretations instead of accepting the first
recognized verb phrase.

Inspect the intent catalog from PR 2, normalization/speech-act layer
from PR 1, entity extraction from PR 3, existing parser, and planners.

### Goals

1.  Generate candidate intent interpretations.
2.  Score them using explainable signals.
3.  Use current game phase and extracted entities as context.
4.  Detect conflicting or ambiguous interpretations.
5.  Return a clarification when confidence is insufficient.
6.  Convert only a selected, safe interpretation into the existing
    canonical command type.

### Suggested result type

```ts
export interface IntentCandidate {
  intentId: SemanticIntentId;
  score: number;
  matchedExamples: string[];
  entities: ExtractedEntity[];
  reasons: string[];
}

export interface IntentClassification {
  selected: IntentCandidate | null;
  candidates: IntentCandidate[];
  needsClarification: boolean;
  clarification?: string;
  reason: 'matched' | 'ambiguous' | 'low_confidence' | 'no_match' | 'unsafe_speech_act';
}
```

### Suggested scoring signals

Start with transparent weights, then tune them against tests. These are
initial hypotheses, not magic constants:

```ts
const SCORE = {
  exactPhrase: 40,
  knownAlias: 25,
  examplePattern: 20,
  resolvedRequiredEntity: 20,
  compatiblePhase: 15,
  contextualReference: 15,
  contradictorySignal: -50,
} as const;
```

Possible scoring:

```ts
function scoreCandidate(candidate: IntentCandidate, context: ClassificationContext): number {
  let score = 0;

  if (candidate.reasons.includes('exact_phrase')) {
    score += SCORE.exactPhrase;
  }

  if (candidate.reasons.includes('known_alias')) {
    score += SCORE.knownAlias;
  }

  if (candidate.reasons.includes('example_pattern')) {
    score += SCORE.examplePattern;
  }

  if (hasAllRequiredEntities(candidate, context)) {
    score += SCORE.resolvedRequiredEntity;
  }

  if (isPhaseCompatible(candidate.intentId, context.state)) {
    score += SCORE.compatiblePhase;
  }

  return score;
}
```

Use real project types and avoid stringly typed checks where possible.

### Ambiguity examples

```text
Check out Mars.
```

Could mean inspect Mars or navigate/orbit, depending on phase and
surrounding wording. Do not force one interpretation when evidence is
insufficient.

```text
I want to know whether I can afford to buy more probes.
```

This is an information/advice question, not a purchase command. The
presence of "buy" must not win over the overall speech act.

```text
Can we go to Mars?
```

This may be a feasibility question rather than an instruction. Answer
whether the destination can be selected/reached, or ask if the player
wants to add it.

```text
Go to Mars, not Venus.
```

The negative alternative must not accidentally become a second
destination or be stripped away.

### Thresholds

Define named constants for: - Minimum score for a candidate. - Minimum
lead over the second candidate. - Conditions requiring clarification.

Do not treat a high score as permission to mutate. The existing
confirmation flow and planners remain in force.

### Parser integration

Introduce a clear pipeline boundary:

```ts
const normalized = normalizeCopilotInput(input);
const extracted = extractCopilotEntities(normalized, state);
const classification = classifyCopilotIntent(normalized, extracted, state, conversationContext);

if (classification.reason !== 'matched' || !classification.selected) {
  return buildClarificationOrFallback(classification);
}

const command = toCanonicalCopilotCommand(classification.selected, state);

return buildExistingProposal(command, state);
```

This is illustrative. Adapt to actual parser/session types. Keep
`parseCopilotCommand` as a stable façade if possible.

### Tests required

- Candidate ranking and deterministic tie-breaking.
- Question versus command distinctions.
- Intent/phase compatibility.
- Missing required entities.
- Ambiguous phrases.
- Negation and conditionals never becoming executable mutations.
- A question containing a mutation verb stays read-only.
- Existing supported commands retain expected canonical mappings.

### Acceptance criteria

The parser no longer relies on the first matching verb as its primary
intent decision. Every selected command still goes through existing
planning and reducer preview.

---

# PR 5 --- Add lightweight conversational reference resolution

**Priority:** 5 --- makes follow-up turns feel like a conversation.

### Agent prompt

Implement PR 5: deterministic conversational context and reference
resolution for StarBot.

Inspect `copilotSession.ts`, message/history types, pending proposal
behavior, parser, and the React hook. Preserve the pure session state
machine and the rule that confirmation is re-planned against live state.

### Goals

Resolve simple references to recent, explicit conversation entities and
pending proposals without introducing an LLM or uncontrolled long-term
memory.

Support examples such as:

```text
Player: Take me to Mars.
StarBot: I can add Mars as your next route stop. Proceed?
Player: Yes.
```

The existing pending-confirmation flow must continue to handle this
safely.

Other follow-ups:

```text
Player: What is my energy?
Player: What about my cargo?
```

```text
Player: Tell me about Mars.
Player: How far away is it?
```

```text
Player: Add Mars to my route.
Player: Actually, go to Venus instead.
```

```text
Player: Show nearby systems.
StarBot: [lists candidates]
Player: The second one.
```

If the system cannot reliably identify "the second one" from a stored,
current candidate list, it must ask for clarification.

### Suggested context type

```ts
export interface ConversationContext {
  lastIntent: SemanticIntentId | null;
  lastEntities: ExtractedEntity[];
  lastMentionedTargets: string[];
  lastCandidateList: Array<{
    id: string;
    label: string;
    entityType: EntityType;
  }>;
  recentTopics: string[];
}
```

Do not duplicate the pending proposal if the session already stores it.
Derive it from the existing session where possible.

### Reference examples

```ts
const references = {
  it: 'most recent compatible singular entity',
  there: 'most recent compatible location',
  that: 'most recent proposal or action, only in a context where the reference is clear',
  theOtherOne: 'a second candidate only if a current ordered candidate list exists',
  again: 'repeat the last safe read-only query or ask before repeating a mutation',
};
```

This is a semantic guide, not a license to resolve every pronoun
mechanically.

### Safety requirements

- A pronoun must resolve only to a recent compatible entity.
- Do not resolve stale references after the game state has materially
  changed.
- Never resolve to hidden/unrevealed entities.
- "Do that" may confirm only when a pending proposal exists and the
  existing confirmation rules recognize the utterance as confirmation.
- Do not treat "maybe", "what if", or "should we" as confirmation.
- "Again" must not silently repeat a mutation.
- "The other one" requires a known candidate list with an unambiguous
  alternative.
- A new explicit target overrides an old referenced target.

### Implementation guidance

- Prefer a pure helper such as
  `resolveConversationReferences(input, context, state)`.
- Keep context bounded: only the small amount needed for recent
  references, not an unbounded transcript scan on every input.
- Decide whether context belongs in `CopilotSession` or is derivable
  from recent messages. Avoid two sources of truth.
- Preserve serialization/transcript behavior and existing tests.
- Do not modify `useCopilotSession` unless the pure session API
  requires a small adapter change.

### Tests required

- Singular pronoun resolution.
- "There" and "that" with/without a compatible antecedent.
- "The other one" with zero, one, and multiple candidate lists.
- Context invalidation after state/phase changes where relevant.
- Pending proposal confirmation and cancellation regressions.
- Pronoun ambiguity leads to clarification.
- No hidden target can be introduced by context.

### Acceptance criteria

Simple multi-turn conversations work predictably, and uncertain
references produce clarification rather than guesses.

---

# PR 6 --- Support multiple clauses, constraints, and conditional requests safely

**Priority:** 6 --- enables more natural compound requests without
unsafe automation.

### Agent prompt

Implement PR 6: parse compound utterances into multiple related intents
and explicit constraints. Do not implement arbitrary autonomous
multi-action execution.

Inspect the current clause splitting in `shipCopilotParser.ts`, intent
classifier, entity extractor, session FSM, and planners.

### Goals

Support utterances such as:

```text
Check my fuel, and if I have enough, let's head to Mars.
```

```text
I want to buy five probes, but don't spend more than 500 credits.
```

```text
Tell me about Mars and then show my energy.
```

```text
Go to Mars, not Venus.
```

The system must represent relationships and constraints rather than
simply returning the first recognized clause.

### Suggested intermediate representation

```ts
export interface ParsedRequest {
  speechAct: SpeechAct;
  intents: ParsedIntent[];
  constraints: ParsedConstraint[];
  conditions: ParsedCondition[];
  needsClarification: boolean;
  clarification?: string;
}

export interface ParsedIntent {
  intentId: SemanticIntentId;
  entities: ExtractedEntity[];
  sourceText: string;
  dependsOn?: number[];
}

export type ParsedConstraint =
  | { type: 'max_credits'; amount: number }
  | { type: 'quantity'; amount: number }
  | { type: 'exclude_target'; targetId: string };

export interface ParsedCondition {
  type: 'if';
  conditionIntentIndex: number;
  dependentIntentIndex: number;
}
```

Adapt the shape to actual requirements. Avoid implementing speculative
constraint types without a consumer.

### Safety and execution rules

- Multiple read-only intents may be answered together if the response
  is clear.
- Multiple mutations should not be executed as an implicit batch in
  this PR.
- A condition such as "if I have enough fuel" requires a deterministic
  state check. If the condition passes, present the proposed mutation
  for the existing confirmation step.
- A maximum-spend constraint must be checked by deterministic code
  against the actual trade total; never trust a model/parser estimate.
- Negated targets such as "not Venus" must be represented as
  exclusions, not positive intents.
- If the user combines incompatible or unclear actions, ask a targeted
  clarification.
- Do not split on punctuation in a way that destroys quoted text,
  decimal numbers, or meaningful clause relationships.

### Implementation approach

Start with a conservative clause/conjunction parser: - `and then`
indicates sequence. - `and` may indicate two independent intents. -
`but not` / `not` may indicate exclusion or negation. - `if` introduces
a condition. - `unless` and other complex constructions may initially
return a clarification.

Keep the grammar intentionally small and documented. Do not claim full
English parsing.

### Tests required

- Two read-only requests in one input.
- Read-only query plus conditional mutation.
- Quantity and spending constraints.
- Positive target plus excluded target.
- Negated mutation.
- Unsupported or ambiguous compound sentences.
- Existing single-command behavior unchanged.
- No implicit multi-mutation dispatch.

### Acceptance criteria

Compound language is represented explicitly and safely. Existing
planners remain authoritative, and all mutations still use the current
proposal/confirmation flow.

---

# PR 7 --- Make fallback and clarification responses contextual

**Priority:** 7 --- high UX value after interpretation quality improves.

### Agent prompt

Implement PR 7: replace generic parser failure messages with
deterministic, state-aware explanations and useful next steps.

Inspect `copilotFallbackText`, `COPILOT_EXAMPLES`, parser rejection
paths, planner blocked messages, onboarding planner, reply/card types,
and `ChatTab.tsx`.

### Goals

1.  Distinguish no-match, unsupported intent, missing entity, ambiguous
    target, ambiguous intent, unsafe speech act, and blocked action.
2.  Provide a short explanation of what StarBot can do next.
3.  Suggest only actions supported in the current game phase/state.
4.  Keep all responses deterministic and testable.
5.  Keep UI presentational; generate response content in the pure
    library layer.

### Example response behavior

Input:

```text
I need to get my ship ready for another expedition.
```

Possible response:

```text
I can help prepare your ship. You can check your energy,
review your cargo, inspect your probes, or review your route.
What would you like to do?
```

Input:

```text
Take me somewhere interesting.
```

Possible response:

```text
I can help find a destination. Would you like to inspect
nearby systems or choose a known system for your route?
```

Input:

```text
Go to the other one.
```

Possible response when there is no unambiguous candidate list:

```text
Which destination do you mean? I don't have a clear
second destination from our recent conversation.
```

Input:

```text
Don't scan.
```

Possible response:

```text
Okay — I won't start a scan. You can ask about scan costs
or scan progress if you'd like.
```

### Suggested response reason type

```ts
export type InterpretationFailureReason =
  | 'no_match'
  | 'unsupported_intent'
  | 'missing_entity'
  | 'ambiguous_entity'
  | 'ambiguous_intent'
  | 'unsafe_speech_act'
  | 'blocked_by_game_state';
```

### Contextual suggestions

Build suggestions from actual supported commands and current phase. For
example: - In the system hub: scan, inspect known systems, route
operations. - While orbiting: scan/orbital progress, land if valid. -
While landed: mine, take off. - In a market: buy/sell supported
resources or probes. - In transit: status/where and abort only if the
existing planner allows it.

Do not duplicate phase guards. Suggestions can be informed by phase, but
actual commands still pass through the planners.

### Tests required

- Each failure reason has a distinct response.
- Suggestions are relevant to the current phase.
- No unsupported feature is suggested.
- Hidden systems are not disclosed in suggestions.
- Negated commands receive an acknowledgement, not a generic command
  list.
- Response templates remain deterministic.
- No UI-specific logic leaks into parser/planner modules.

### Acceptance criteria

A player who uses unsupported natural language receives a useful next
step instead of a dead-end error. `ChatTab.tsx` remains a thin
presentation component.

---

# PR 8 --- Build a realistic natural-language benchmark and regression corpus

**Priority:** 8 --- makes future improvements measurable and prevents
regressions.

### Agent prompt

Implement PR 8: create a comprehensive benchmark/test corpus for
StarBot's English understanding. This PR should focus on test coverage
and evaluation tooling, not new parsing features unless a failing test
reveals a small, clearly scoped bug.

Inspect all existing StarBot parser, onboarding, matching, session,
hook, and fixture tests.

### Goals

Create a corpus of at least 500 realistic utterances, grouped by
category. Prefer a compact data-driven fixture over hundreds of
repetitive test functions.

Suggested categories:

1.  Direct commands.
2.  Polite requests.
3.  Indirect commands.
4.  Synonyms and paraphrases.
5.  Entity-before-verb sentence structures.
6.  Entity-after-verb structures.
7.  Questions containing command verbs.
8.  Suggestions and advisory requests.
9.  Negation.
10. Conditional requests.
11. Quantities and units.
12. Typos and misspellings.
13. Ambiguous targets.
14. Ambiguous intents.
15. Follow-up references and pronouns.
16. Multi-clause requests.
17. Unsupported capabilities.
18. Phase-incompatible commands.
19. Fog-of-war and hidden-target probes.
20. Confirmation/cancellation language.

### Suggested fixture schema

```ts
export interface NluFixture {
  id: string;
  category: string;
  input: string;
  expected: {
    speechAct?: SpeechAct;
    intentId?: SemanticIntentId;
    commandKind?: CopilotCommand['kind'];
    entities?: Array<{
      type: EntityType;
      value: string | number;
    }>;
    needsClarification?: boolean;
    mustNotProposeMutation?: boolean;
  };
  stateScenario: string;
}
```

Use actual fixture/state builders in the repository. Do not invent
opaque state snapshots if a shared test fixture already exists.

### Example fixture rows

```ts
const examples: NluFixture[] = [
  {
    id: 'polite-navigate-001',
    category: 'polite_request',
    input: 'Could you please take me to Mars?',
    expected: {
      intentId: 'navigate_to',
      needsClarification: false,
    },
    stateScenario: 'known-destination',
  },
  {
    id: 'question-buy-001',
    category: 'question_with_mutation_verb',
    input: 'Can I afford to buy five probes?',
    expected: {
      speechAct: 'QUESTION',
      mustNotProposeMutation: true,
    },
    stateScenario: 'market-with-known-credits',
  },
  {
    id: 'negation-scan-001',
    category: 'negation',
    input: "Don't scan the system.",
    expected: {
      speechAct: 'NEGATED_COMMAND',
      mustNotProposeMutation: true,
    },
    stateScenario: 'unscanned-system',
  },
  {
    id: 'entity-before-verb-001',
    category: 'entity_order',
    input: 'Mars is where I want to go next.',
    expected: {
      intentId: 'navigate_to',
      entities: [{ type: 'system', value: 'mars-system-id' }],
    },
    stateScenario: 'known-destination',
  },
];
```

Replace example IDs and values with real test fixture identifiers.

### Metrics

Produce a deterministic test summary for: - Intent accuracy. -
Speech-act accuracy. - Entity extraction accuracy. - Clarification
precision/recall where practical. - Unsafe mutation proposal count. -
Hidden-entity leakage count. - Regression count.

Safety metrics are especially important: - Negated utterances producing
mutation proposals: target **zero**. - Conditional/advisory/question
utterances producing unauthorized mutations: target **zero**. - Hidden
entities resolved or disclosed: target **zero**.

Do not use a single aggregate accuracy score that hides safety failures.

### Test strategy

- Keep ordinary unit tests fast.
- If a larger corpus is slower, expose it as a separate benchmark
  script/test command.
- Make the corpus deterministic and suitable for CI.
- Report failures with the input, expected result, actual result, and
  category.
- Avoid asserting brittle response prose when semantic result
  assertions are sufficient.

### Acceptance criteria

The repository has a repeatable benchmark that can demonstrate whether
future parser changes improve natural-language understanding without
weakening safety.

---

# PR 9 --- Optional: add a controlled domain-specific learning workflow

**Priority:** 9 --- optional, only after the deterministic pipeline and
benchmark are mature.

### Agent prompt

Explore whether StarBot can improve phrase coverage through a
developer-maintained, offline training-data workflow. Do not add runtime
machine learning or a model dependency in this PR.

### Goals

- Convert anonymized, manually authored example utterances into
  catalog examples or benchmark fixtures.
- Identify utterances that repeatedly fail and group them by missing
  language pattern.
- Suggest new patterns without automatically modifying production
  vocabulary.
- Keep all runtime behavior deterministic.
- Avoid collecting or transmitting player chat by default.

### Possible developer tool

```ts
interface UtteranceReview {
  input: string;
  expectedIntent: SemanticIntentId | 'clarify' | 'unsupported';
  expectedEntities?: ExtractedEntity[];
  notes?: string;
}
```

A developer can review a CSV/JSONL file of manually curated utterances,
run the benchmark, and receive a report showing: - Unrecognized
paraphrases. - Conflicting intent examples. - Missing entity patterns. -
Potentially unsafe negation/conditional cases.

No user data should be uploaded or sent to an external service. Do not
add telemetry without a separate explicit product decision and privacy
review.

### Acceptance criteria

The tool helps maintainers improve the deterministic language catalog
using reviewed examples, without changing game runtime architecture.

---

# Cross-PR definition of done

Every agent session must:

1.  Read the relevant source files and tests before editing.
2.  Inspect package scripts and use the repository's actual
    test/lint/type-check commands.
3.  Make only changes relevant to that PR.
4.  Add or update tests alongside implementation.
5.  Preserve the pure state-machine engine boundary.
6.  Preserve fog-of-war protections and all planner/reducer validation.
7.  Preserve confirmation and cancellation semantics.
8.  Avoid adding dependencies unless justified and explicitly
    documented.
9.  Run focused tests first, then the broadest practical validation.
10. Report:

- What changed.
- Which files changed.
- Tests and checks run, with actual outcomes.
- Any known limitations.
- Any follow-up work needed.

## Recommended order and expected value

---

                          Order PR                Main benefit      Risk

---

                      1 English           Understand        Low--medium
                        normalization and polite/indirect
                        speech acts       requests safely

                      2 Semantic intent   Expand language   Low
                        catalog           coverage
                                          maintainable

                      3 Independent       Understand        Medium
                        entity extraction flexible word
                        order and
                        arguments

                      4 Ranked intent     Resolve competing Medium--high
                        classification    meanings and
                        ambiguity

                      5 Conversational    Understand        Medium
                        reference         follow-up turns
                        resolution

                      6 Compound requests Understand        High
                        and constraints   multi-part
                        instructions

                      7 Contextual        Make failures     Low
                        fallback          useful and
                        responses         conversational

                      8 NLU benchmark     Measure and       Low
                        corpus            protect quality

                      9 Optional          Improve           Low--medium
                        review/learning   vocabulary
                        workflow          systematically

---

**Practical recommendation:** merge and evaluate each PR before starting
the next agent session. Do not ask one agent to implement the entire
plan in one pass. The staged approach makes regressions easier to locate
and lets the benchmark guide later work.

---

## Future Work

- "Show nearby systems" has no catalog intent, so "the second one" only works after an ambiguous-name reply such as "Take me to Te." It needs a listing intent first.
- "Tell me about X" still asks "Proceed?" before answering. That is INT-005 work (W4), so I left it alone.
- A condition on a route plot, such as "if I have enough, let's head to Mars," needs the route's Energy cost. Plotting does not compute it yet, so "if I have enough" gates only warp and scan.
- The entity extractor reads "am" in "where am I" as the element Americium. Compound answers route around it for onboarding questions, but the extractor needs a fix.
- "unless", "when", "once", "after" and "instead of" are not supported clause links yet. "unless" gets a clarification. The others are refused or fail target matching.
- The unsupported-action words in `copilotFallbacks.ts` (refuel, repair, upgrade, pause, nearby) are a fixed list. A feature that ships must remove its word from that list in the same change.
- Parser-worded refusals (missing entity, ambiguous target, ambiguous intent, unsafe speech act) keep the parser's text and carry no reason tag. Add a tag when a caller must branch on the reason.
- A negated command gets an acknowledgement and no next steps. A reply that offers the negated step again would confuse the player, so the next-step list is left out on purpose.
- The NLU benchmark (`src/test/nlu/`) has 517 utterances in 20 categories. Its known gaps are in `nluKnownGaps.ts`, each with its cause. Remove a gap's entry in the PR that fixes it.
- Advisory wording outside the suggestion list, such as "consider mining carbon", still reads as a command. Some of these lines propose nothing only because the current screen blocks them.
