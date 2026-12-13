# StarBot Architecture & UX Improvement Plan (Prioritized AI Prompts)

## Executive Diagnosis: Chat Transcript vs. Architecture Review

Reviewing the `run-5j2dsw` session transcript alongside the 6-stage pipeline review reveals four distinct failure classes—three directly visible in the live transcript and one high-severity safety gap in the pipeline:

1. **iOS Voice-to-Text Dictation Normalization (`"orbit, Hawking C – one"` $\rightarrow$ Ambiguous Failure):**
   - **What happened in the chat:** iOS dictation inserted a comma after the verb (`orbit,`), converted `c-1` into `C – one` (en-dash + spoken number word), and tokenized into `["orbit", "hawking", "c", "one"]`. Because `NUMBER_WORDS` (`"one"` $\rightarrow$ `"1"`) is only parsed as a `quantity` entity rather than normalized inside body/target identifiers (`"c-1"` / `"c1"`), `"c"` and `"one"` failed to reassemble into `Hawking c-1`, triggering a false `"Which one do you mean?"` refusal.
2. **Verb & Advice-Phrase Typo Fragility (`"what should i di next"` $\rightarrow$ Unanswered Fallback):**
   - **What happened in the chat:** A single-character typo (`"di"` instead of `"do"`) broke exact subsequence matching in `classifyCopilotIntent` (`example_pattern` / `known_alias`) and exact-token `verbHits`, causing StarBot to reject a question it knows how to answer—ironically echoing `"what should I do next?"` back in its fallback list.
3. **Unscoped "Wall of Text" Help (`"help me"` $\rightarrow$ 22-Bullet Dump):**
   - **What happened in the chat:** Typing `"help me"` dumped every command across all game phases at once, overwhelming a mobile viewport (`390×844`) and advertising out-of-phase commands (e.g., `mine <element>` while `IN_TRANSIT`, `buy 3 <element>` outside `SPACEPORT_MARKET`).
4. **Fail-Open Direct Execution on Unlisted Stop/Hedge Words (Architecture Risk #1):**
   - **What happens in the pipeline:** Commands in `DIRECT_CHANGE_KINDS` (`mine`, `orbit`, `scan`, `select`, `undock`, etc.) execute immediately without confirmation, and `classifySpeechAct` defaults unrecognized phrasing to `'COMMAND'`. Phrases like `"stop mining iron"` or `"avoid orbit"` bypass `NEGATION_WORDS` and execute the mutation immediately.

---

## Priority Matrix

| Priority | Story ID     | Focus Area                                                                                                      | Source                                      | Recommended Model                        |
| :------- | :----------- | :-------------------------------------------------------------------------------------------------------------- | :------------------------------------------ | :--------------------------------------- |
| **P0**   | **US-CP-01** | iOS Dictation Normalization & Spoken-Number Target Reassembly (`"Hawking C – one"` $\rightarrow$ `Hawking c-1`) | Chat Transcript + Stage 1/2/5               | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **P0**   | **US-CP-02** | Fail-Closed Guardrails for Stop/Hedge Verbs & Silent Fuzzy Direct-Action Protection                             | Architecture Risks #1, #2, #3, #7           | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **P1**   | **US-CP-03** | Progressive, Phase-Scoped Help & Interactive Command Drill-Down (Eliminating the Wall of Text)                  | Chat Transcript + UX Request                | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **P1**   | **US-CP-04** | Typo-Tolerant Verb & Advice-Phrase Matching (`"what should i di next"`, `"stauts"`, `"landd"`)                  | Chat Transcript + Risk #5                   | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **P2**   | **US-CP-05** | Unified Normalization/Entity View, No-Arg Target Validation & Intent Audit Telemetry                            | Architecture Risks #6, #8, #9, #10, #12     | `nvidia/nemotron-3-ultra-550b-a55b:free` |
| **P2**   | **US-CP-06** | Natural Body-in-System Locators (`"Luna in Sol"`), Price Drill-Downs & Vague Anaphora (`"the closest one"`)     | Architecture Risks #15, #16 + Deferred Gaps | `nvidia/nemotron-3-ultra-550b-a55b:free` |

---

## Prioritized User Stories (Ready-to-Paste AI Prompts)

### P0 — Story 1 (`US-CP-01`): iOS Voice-to-Text Dictation Normalization & Target Identifier Reassembly

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-01 — iOS Voice-to-Text Dictation Normalization & Spoken-Number Target Reassembly

USER STORY:
As an iOS player using voice-to-text dictation in StarBot chat, I want dictated punctuation, en-dashes/em-dashes, spoken number words ("one", "two", "ten"), and separated planet/moon designators (e.g., "orbit, Hawking C – one" or "scan hawking c 1") to normalize cleanly into canonical target identifiers ("Hawking c-1") so StarBot executes my command instead of failing with an ambiguity error.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-01.REQ-01: Normalize iOS voice-to-text punctuation (commas after command verbs such as "orbit, Hawking", en-dashes `–`, em-dashes `—`, and stray hyphens/periods) before verb and target extraction.
- US-CP-01.REQ-02: Convert spoken cardinal and ordinal number words ("zero" through "twenty", plus "first", "second", "third") into canonical digit equivalents when adjacent to system, body, or contract identifiers (for example, "Hawking C – one" and "Hawking c one" both resolve to "Hawking c-1"; "contract two" resolves to "contract 2").
- US-CP-01.REQ-03: Reassemble split multi-token body designators (`<system> <letter> <number>`, such as `["hawking", "c", "1"]` or `["hawking", "c-1"]`) during entity extraction and target matching (`matchTarget` / `resolveTarget`) while preserving existing `QUANTITY_WINDOW` behavior for resource quantities (such as "buy one iron").
- US-CP-01.REQ-04: Never bypass fog-of-war scoping (`revealedNodeIds` / reachable bodies) or auto-guess across genuine ties when normalized tokens remain ambiguous.
- US-CP-01.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `normalizeCopilotInput`, `extractCopilotEntities`, `scanTokens`, `NUMBER_WORDS`, `resolveCommand` (`resolveOrbit`, `resolveSystemCommand`), and `matchTarget` (`normalizeKey`) in `src/lib/`.
- Keep `src/engine/` completely untouched and pure (zero React/DOM/side-effect imports).
- Pipeline details:
  1) In normalization/tokenization, normalize Unicode dashes (`\u2013`, `\u2014`) to `-` and treat post-verb commas (e.g., `orbit, ...`, `mine, ...`, `select, ...`) as whitespace delimiters rather than clause breaks that sever the verb from its argument.
  2) Add a target-token compounder in entity extraction / target resolution that joins adjacent `<revealedSystem> + <singleLetter> + <digitOrNumberWord>` sequences (e.g., `hawking` + `c` + `one` -> candidate key `hawkingc1`) before running `matchTarget` against `bodyCandidates`, while leaving `<quantity> + <element>` (`buy one iron` -> quantity `1`, element `Fe`) intact.
  3) Ensure `extractCopilotEntities` does not emit spurious `unresolvedMentions` or false `ambiguities` when a multi-token body name (`Hawking c-1`) is matched as a single composite body entity.
- Add unit tests in the StarBot parser/entity test suite covering:
  * `"orbit, Hawking C – one"` -> resolves to `orbit` on `Hawking c-1`.
  * `"scan hawking c one"` / `"orbit hawking c 1"` -> resolves to `Hawking c-1`.
  * `"buy one nitrogen"` / `"wait two hundred seconds"` -> preserves numeric quantity `1` and `200`.
  * Unrevealed or genuinely tied body names still return `ambiguous` / not-found without leaking hidden systems.
```

---

### P0 — Story 2 (`US-CP-02`): Fail-Closed Guardrails for Stop/Hedge Verbs & Silent Fuzzy Direct Actions

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-02 — Fail-Closed Speech-Act Guardrails & Fuzzy Auto-Correction Confirmation Gate

USER STORY:
As a player, I want StarBot to refuse or clarify negative/avoidance phrasing (such as "stop mining iron" or "avoid Hawking") and ask for confirmation whenever a direct action relied on a fuzzy typo correction, so StarBot never executes an unintended state mutation behind my back.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-02.REQ-01: Treat prohibitive, cessation, and avoidance lead-ins (`stop`, `quit`, `cease`, `halt`, `avoid`, `skip`, `don't bother`, `never mind`) as `NEGATED_COMMAND` / hesitant speech acts rather than executable `COMMAND` mutations (while preserving explicit standalone commands like `abort` for cancelling an active warp hop).
- US-CP-02.REQ-02: When `classifySpeechAct` does not find an explicit command pattern or hesitant marker, return `'UNKNOWN'` instead of defaulting silently to `'COMMAND'`, and require either a clear lexical/intent match or read-only status/question fallback before proposing any mutation.
- US-CP-02.REQ-03: Require explicit confirmation (`requires-confirmation` policy) whenever a mutating `DIRECT_CHANGE_KINDS` command (`mine`, `select`, `deselect`, `undo`, `scan`, `orbit`, `wait`, `roll`, `port`, `market`, `undock`, `contract_complete`, `clear_chat`) resolved its target via fuzzy typo matching (`matchVia === 'typo'`) or short-prefix guessing rather than an exact match.
- US-CP-02.REQ-04: Keep exact-match `DIRECT_CHANGE_KINDS` commands and all read-only queries (`status`, `where`, `cargo`, `tell me about <system>`, `what should I do next`) confirmation-free when `confirmations` are enabled.
- US-CP-02.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `classifySpeechAct`, `NEGATION_WORDS`, `ARGUMENT_NOISE`, `NOISE_TOKENS`, `runText`, `matchTarget`, `proposalFromResolution`, and `getCopilotActionPolicy` in `src/lib/`.
- Keep `src/engine/` pure and untouched.
- Implementation rules:
  1) Remove `stop` / `avoid` from silent `ARGUMENT_NOISE` stripping when they precede a mutating verb; classify utterances led by cessation/avoidance verbs (`stop mining iron`, `avoid landing`) as `NEGATED_COMMAND` (or a dedicated read-only refusal explaining how to stop/leave, e.g., switching elements or departing). Preserve standalone `abort` / `cancel` intents.
  2) Align prefix length thresholds between `extractCopilotEntities` and `matchTarget` (`>= 3` characters for unambiguous prefix resolution; `< 3` characters returns `ambiguous` unless an exact element symbol/ID match).
  3) Thread `resolvedVia: 'exact' | 'prefix' | 'typo'` onto `ParsedCopilotProposal` so `getCopilotActionPolicy` upgrades `execute-without-confirmation` to `requires-confirmation` whenever `resolvedVia === 'typo'` on a mutating command, surfacing the auto-correction note (`"Did you mean ...?"`) before executing.
- Add regression tests verifying `"stop mining iron"` never dispatches a mining action, `"orbit Hwking c-1"` (typo) triggers confirmation with the corrected name, and exact `"orbit Hawking c-1"` still executes directly.
```

---

### P1 — Story 3 (`US-CP-03`): Progressive, Phase-Scoped Help & Command Drill-Down (Eliminating the Wall of Text)

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-03 — Progressive, Phase-Scoped Help & Topic Drill-Down in StarBot

USER STORY:
As a player on a mobile screen, I want "help" to show a concise, phase-aware summary of what I can do right now plus quick category drill-downs (such as "help navigation", "help mining", "help market", "help contracts", or "help all"), so I am not overwhelmed by a 20-line wall of text containing commands I cannot use in my current game phase.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-03.REQ-01: When the player asks `"help"` or `"help me"` without a topic, display a compact response (maximum 6–8 lines) tailored to the active `gamePhase` and current location, highlighting 3–4 immediately valid commands/questions and listing available help categories (`navigation`, `scanning & mining`, `market & probes`, `contracts`, `all`).
- US-CP-03.REQ-02: Support progressive category drill-down queries (`"help navigation"`, `"help mining"`, `"help scan"`, `"help market"`, `"help probes"`, `"help contracts"`, `"help system"`, and `"help all"` / `"list all commands"`) derived directly from the canonical intent/command catalog (`INTENTS`).
- US-CP-03.REQ-03: Never present out-of-phase commands as currently actionable in the default `"help"` overview (for example, do not suggest `mine <element>` while `IN_TRANSIT`, or `buy <n> <element>` outside `SPACEPORT_MARKET`).
- US-CP-03.REQ-04: Render tappable quick-prompt chips (`>= 44x44px` touch targets) under the help message in `ChatTab.tsx` for the top 2–3 phase-relevant actions and category drill-downs so mobile players can tap instead of typing.
- US-CP-03.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `copilotIntentCatalog.ts`, `copilotPlanner.ts` (`planInfoCommand`), and `src/components/drawer/ChatTab.tsx`.
- Do NOT create a second hardcoded command list; derive both the phase-filtered overview and category drill-downs from `INTENTS` metadata (`phaseHints`, `readOnly`, `commandKind`, `examples`) and live `GameState` guards (`gamePhase`, `currentEnergy`, `credits`, scanned status).
- Keep `src/engine/` pure and untouched. Obey `ActionButton` / Elemental UI primitives and `>= 44x44px` touch target rules in `ChatTab.tsx` (`390x844` iOS portrait safe-area layout, zero horizontal overflow).
- Add unit tests verifying `"help"` output differs cleanly between `IN_TRANSIT`, `STAR_SYSTEM_HUB`, `ORBITING_BODY`, `LANDED_MINING`, and `SPACEPORT_MARKET`, and that `"help contracts"` / `"help all"` return complete category listings.
```

---

### P1 — Story 4 (`US-CP-04`): Typo-Tolerant Verb & Advice-Phrase Matching (`"what should i di next"`, `"stauts"`, `"landd"`)

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-04 — Typo-Tolerant Verb & Advice-Phrase Matching

USER STORY:
As a player typing quickly on a phone keyboard, I want minor misspellings in command verbs and common question phrases (such as "what should i di next", "stauts", "landd", "orbti", or "sel iron") to be recognized via bounded fuzzy matching so StarBot understands my intent instead of bouncing me to a fallback error.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-04.REQ-01: Apply bounded Damerau-Levenshtein typo tolerance (`maxTypos`: `0` for `< 4` chars, `1` for `4–5` chars, `2` for `>= 6` chars, adjacent transposition = `1`) to command verbs in `verbHits` and non-slot keywords in `classifyCopilotIntent` (`matchesPhrase`) when exact token matching finds no hit.
- US-CP-04.REQ-02: Resolve single-character typos in canonical advice/status questions (such as `"what should i di next"` $\rightarrow$ `"what should i do next"` and `"stauts"` $\rightarrow$ `"status"`) automatically for read-only intents.
- US-CP-04.REQ-03: Never allow fuzzy verb matching to resolve across ambiguous ties (e.g., if a 4-letter typo is equidistant between two verbs, return a clarification prompt listing both candidates instead of guessing) or override safety/negation gates.
- US-CP-04.REQ-04: When a mutating verb resolves via fuzzy typo correction (e.g., `"landd"` $\rightarrow$ `land`), route through `US-CP-02`'s confirmation gate (`requires-confirmation`) showing the corrected verb before execution.
- US-CP-04.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `verbHits` in `copilotVocabulary.ts`, `matchesPhrase` / `signalsFor` in `classifyCopilotIntent`, and `editDistance` in `copilotMatch.ts`.
- Keep `src/engine/` pure and untouched.
- Guardrails to prevent false positives:
  1) Run exact `verbHits` first; only invoke fuzzy verb/phrase fallback when exact `verbHits` is empty AND the token is not a stopword, article, or known entity (`system` / `body` / `element`).
  2) Apply a slightly lower lexical score (e.g., `15` pts instead of `20`/`25` pts) for fuzzy-matched intent phrases so exact matches always outrank fuzzy matches.
  3) Protect short 2–3 character tokens (`"do"`, `"go"`, `"no"`, `"in"`, `"on"`, `"to"`) inside multi-word question templates (`"what should i <tok> next"`) via template-slot tolerance (`maxTypos = 1` when surrounded by ≥ 3 exact template anchor words) without enabling 1-typo matching on arbitrary standalone 2-letter words.
- Add unit tests covering `"what should i di next"`, `"stauts"`, `"landd"`, `"crago"`, and ambiguous verb typos.
```

---

### P2 — Story 5 (`US-CP-05`): Single-Pass Normalization/Extraction, Wrong-Target Validation & Audit Telemetry

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-05 — Single-Pass Context Pipeline, Wrong-Target Rejection & Classifier Audit Telemetry

USER STORY:
As a developer and player, I want StarBot to analyze each clause once with a single consistent entity view, reject unknown target arguments on no-arg commands (such as "scan Ghost" instead of silently scanning the current system), and record why an intent was selected so chat exports are easy to debug.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-05.REQ-01: Eliminate divergent double extraction by producing a single canonical `ClauseAnalysis` (holding normalized text, case-preserved raw tokens for `unresolvedMentions`, extracted entities, and intent classification metadata) shared across `parseClause`, `isAnswerableNow`, and `proposalFromResolution`.
- US-CP-05.REQ-02: Reject unrecognized target arguments passed to subjectless commands (`scan Ghost`, `status Vega`, `land UnknownWorld`) with a clear not-found/scope message instead of silently dropping `args` and running the command on the current location. Allow legitimate self-referential modifiers (`scan here`, `scan system`, `scan current system`).
- US-CP-05.REQ-03: Remove duplicate `contractProposalFor` execution between `parseCopilotCommand` and `parseClause` by unifying pre-parsers and verb intents behind a single ordered dispatch pipeline, and protect decimal numbers (e.g., `2.5`) in `parseCopilotCommand`'s clause splitter so it matches `segmentRequest`.
- US-CP-05.REQ-04: Validate at catalog test/startup time that every `requiredSlot` in `INTENTS` maps to a valid `SLOT_ENTITY_TYPE` (failing loudly rather than silently waiving missing slot types) and record `selectedIntentId`, `selectionPath` (`'classifier'` | `'verb_fallback'` | `'pre_parser'`), `score`, and `resolvedVia` on `ParsedCopilotProposal` (excluded from standard user chat bubbles, included in debug/export diagnostics if enabled).
- US-CP-05.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `parseCopilotCommand`, `parseClause`, `proposalFromResolution`, `resolveCommand` (specifically its default no-arg fallback branch), `isAnswerableNow`, `copilotIntentCatalog.ts`, and `copilotClauses.ts`.
- Keep `src/engine/` pure and untouched.
- For `US-CP-05.REQ-02`, define an explicit `SELF_LOCATION_ALIASES = new Set(['here', 'this', 'current', 'system', 'planet', 'body', 'world', 'ship', 'status'])` so `"scan here"` and `"scan current system"` continue working seamlessly while `"scan Ghost"` returns `{ error: 'Unknown or unrevealed target "Ghost".' }`.
- Add unit tests for `"scan Ghost"` (rejected), `"scan here"` (accepted), decimal preservation (`"wait 2.5 minutes"` / `"2.5"` not split mid-number), and catalog slot integrity.
```

---

### P2 — Story 6 (`US-CP-06`): Natural Body-in-System Locators, Price Drill-Downs & Vague Anaphora

```text
RECOMMENDED MODEL: nvidia/nemotron-3-ultra-550b-a55b:free

TASK: Implement US-CP-06 — Body-in-System Locators ("Luna in Sol"), Market Price Drill-Downs & Contextual Pronouns

USER STORY:
As a player, I want to refer to planets and moons using natural phrasing ("orbit Luna in Sol" or "tell me about Hawking c-1 in Hawking"), ask market price questions ("what does iron cost?"), and use contextual references ("scan the closest one" or "orbit that planet"), while strictly respecting fog of war and engine state.

1. END-USER REQUIREMENTS (ASD-STE100):
- US-CP-06.REQ-01: Support `<bodyName> in <systemName>` and `<bodyName> at <systemName>` locator phrasing in addition to `<systemName>: <bodyName>` and `<systemName>-<bodyName>`, resolving only against revealed systems and their discovered/reachable bodies.
- US-CP-06.REQ-02: Support read-only element price queries (`"what does <element> cost?"`, `"price of <element>"`, `"how much is <element> worth?"`) using real Spaceport market prices from `GameState` when at a Spaceport (or clearly stating that docking at a Spaceport Market is required to view live Bid/Ask prices, without fabricating numbers).
- US-CP-06.REQ-03: Extend `resolveConversationReferences` to resolve contextual noun phrases (`"that planet"`, `"that moon"`, `"that system"`, `"the closest one"`, `"the unscanned one"`) when `ConversationContext` or current-system `GameState` yields a single unambiguous discovered candidate, and ask a concise clarifying question when multiple candidates match.
- US-CP-06.REQ-04: Ensure all new intents and locators remain 100% read-only where appropriate (zero confirmation required for price/info queries) and leak zero unrevealed systems, bodies, or resources.
- US-CP-06.REQ-05: Pass `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`, and `npm run build` with exit code 0.

2. TECHNICAL CONSTRAINTS & IMPLEMENTATION HINTS (NON-REQ):
- Inspect `extractCopilotEntities`, `resolveSystemCommand`, `resolveOrbit`, `resolveConversationReferences`, `ConversationContext`, and `copilotInfoPlanner.ts` in `src/lib/`.
- Keep `src/engine/` pure and untouched; read Spaceport market pricing strictly via existing pure engine pricing helpers/state fields.
- Add unit tests covering `"orbit Luna in Sol"`, `"what does iron cost?"` (both inside `SPACEPORT_MARKET` and outside in `STAR_SYSTEM_HUB`), `"scan the unscanned one"` (single vs. multiple unscanned bodies), and fog-of-war refusal for unrevealed `"X in UnrevealedSystem"`.
```
