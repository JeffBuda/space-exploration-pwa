StarBot Second-Phase Implementation Plan
Prioritized AI coding prompts — one PR / agent session per prompt
This plan assumes the first natural-language implementation is already complete and working. The original architecture—semantic intent catalog, speech-act classification, entity extraction, fuzzy matching, conversation context, planner integration, and deterministic tests—is already in place.

The goal here is to extend the existing StarBot, not rebuild it.

Repository: JeffBuda/space-exploration-pwa

1. Architecture orientation for every implementing agent
   The known StarBot implementation lives under src/lib/. Do not move it into the planned src/starbot/ organization as part of this work.

Known relevant modules:
File Responsibility
src/lib/shipCopilotParser.ts Free-text parsing and target resolution
src/lib/copilotVocabulary.ts Aliases, vocabulary, confirmation/cancellation terms
src/lib/copilotMatch.ts Exact, prefix, bounded fuzzy matching
src/lib/copilotOnboardingIntents.ts Onboarding and conversational questions
src/lib/copilotPlanner.ts Routes canonical commands to planners
src/lib/copilotPlanSupport.ts Planning helpers and reducer-preview execution
src/lib/copilotFlightPlanner.ts Warp, scan, orbit, land, takeoff, mine, trade, probe
src/lib/copilotRoutePlanner.ts Route editing, route information, telemetry
src/lib/copilotInfoPlanner.ts Status, location, cargo, probes, energy, codex, goals, help
src/lib/copilotOnboardingPlanner.ts Read-only onboarding answers
src/lib/copilotSession.ts Pure session state machine, transcript, proposals, confirmation
src/hooks/useCopilotSession.ts React adapter and dispatch integration
src/components/layout/drawer/ChatTab.tsx Chat interface

Non-negotiable architectural rules
Every prompt below should repeat these boundaries to the coding agent:

1. Do not rebuild the NLU architecture. Extend the implementation that already exists.
2. Keep the game engine as the sole source of truth.
3. Keep all mutations flowing through the existing planner, reducer-preview validation, and session policy.
4. Never let StarBot or the solver mutate game state directly.
5. Preserve fog-of-war and discovery restrictions.
6. Never reveal hidden systems, bodies, resources, contracts, probe discoveries, or other hidden state.
7. Keep questions and read-only queries separate from executable commands.
8. Preserve negation, conditionals, uncertainty, and ambiguity protections.
9. Do not add an LLM or a large runtime dependency.
10. Do not introduce duplicate intent catalogs, entity resolvers, or command execution paths.
11. Do not move files or perform the planned src/starbot/ migration.
12. Inspect current types, tests, and actual game mechanics before implementing anything.
    Two interpretation notes

- Your item 11 appears to request a solver-style end-to-end test that wins ten game seeds using only the chat interface. I have interpreted it that way.
- Item 18 was blank, so I have not invented a feature for it.
- The Arc Welder request is treated as an investigation and integration task. The agent must inspect the existing mini-game before deciding what StarBot should do with it.

2. Prioritized implementation prompts
   PR 1 — Improve conversational behavior, greetings, and confirmation policy
   P0 — foundational
   Purpose: Make StarBot feel like a friendly conversational assistant rather than a command-line parser, while making execution rules explicit.
   Prompt for the coding agent
   You are enhancing an existing deterministic natural-language assistant. The first-phase NLU architecture is already implemented. Do not rebuild the parser, speech-act classifier, or semantic intent catalog.

Inspect the existing implementation and tests, then implement a consistent interaction contract.
Requirements
A. Questions are welcome

Remove or replace the existing response:
That's a question, not a command. Tell me what to do — I'll ask you to confirm before anything changes.

Questions are a normal and welcome way to interact with StarBot.

Examples:
User says Expected behavior
"Can I mine iron?" Explain whether mining is possible
"Should I mine iron?" Give advice, eventually through the solver advisor
"What can I do here?" Describe available options
"What is at this planet?" Provide available information
"How do I use probes?" Explain the feature
"Mine iron" Treat as a direct instruction
"Maybe I should mine iron" Do not execute
"Don't mine iron" Do not execute
"If iron is available, mine it" Do not execute unconditionally

If an utterance is a question about a mutation, answer the question rather than executing the mutation.

B. Greeting detector and introduction

Support:

- "Hi"
- "Hello"
- "Hey StarBot"
- "Good morning"
- "Good evening"
- "Who are you?"
- "What can you do?"
  Provide a friendly introduction that explains StarBot's role and gives a couple of examples of supported interactions.

Do not let greeting detection swallow other intents.

For example, "Hi, what's my cargo?" should still return cargo information.

C. Centralized confirmation policy

Implement a clear policy for each planned action:
Operation Confirmation
Status, cargo, location, help No
System/body inspection No
Probe status No
Solver advice No
Copy chat log No
Valid, fully resolved mining command No
Other existing mutations Preserve existing confirmation policy

Mining must still pass all normal validation.

A missing or ambiguous element must trigger clarification. An unavailable element, invalid phase, insufficient resources, or reducer rejection must still prevent execution.

Do not remove confirmation from unrelated mutations.
Suggested implementation
Adapt this to the existing types rather than introducing duplicate types.
type CopilotActionPolicy =
| "read-only"
| "execute-without-confirmation"
| "requires-confirmation"
| "clarification-required"
| "not-executable";

function getCopilotActionPolicy(
plan: CopilotPlan,
context: CopilotContext
): CopilotActionPolicy {
// Decide from canonical plan type, resolution state,
// and planner validation — never raw text alone.
}

Acceptance criteria

- Greetings and introductions work.
- Mixed greetings and questions work.
- Questions are answered rather than rejected.
- Valid mining commands do not require confirmation.
- Other mutation confirmation behavior is unchanged.
- Negated, conditional, and tentative commands never execute.
- Read-only queries never create pending proposals.

PR 2 — Make status screen- and phase-aware
P0 — high usability impact
Purpose: Make status useful regardless of which activity or screen the player is currently in.
Prompt for the coding agent
Inspect copilotInfoPlanner.ts, the game phase/state types, and all relevant activity state.

Extend the existing status intent. Do not create a parallel status command or duplicate game-state interpretation.

Status should respond contextually to the player's current activity.
Mining status must include

- Where the ship/player is.
- Which element is being mined.
- How much longer the mining operation will take.
- How much of that element is already in cargo.
- Relevant capacity constraints, if available.
  Inspect other game phases
  Implement concise phase-specific status responses where the game actually exposes useful information.
  Phase/activity Suggested status details
  Normal exploration Current system/body, ship condition
  Mining Location, element, remaining time, cargo quantity
  Warp/transit Destination, progress, remaining time
  Orbit Current body and local context
  Landing/takeoff Current body and operation progress
  Probe operation Active probe and its current state
  Space base Current base and relevant services

Do not invent progress values or timers. Use authoritative game-state fields.
Suggested implementation
function buildStatusResponse(
state: Readonly<GameState>,
visibility: CopilotVisibilityContext
): CopilotResponse {
switch (getCurrentGamePhase(state)) {
case "mining":
return buildMiningStatus(state, visibility);

    case "transit":
      return buildTransitStatus(state, visibility);

    default:
      return buildGeneralStatus(state, visibility);

}
}

Use existing phase types and helpers.
Acceptance criteria

- Table-driven tests for all major phases.
- Mining status includes all four requested details.
- Test zero progress, partial progress, and completion boundaries.
- No hidden information leaks.
- Status remains read-only.
- Responses are concise.

PR 3 — Complete mining command and conversational element follow-up
P0 — explicit feature gap
Purpose: Make mining a complete natural-language interaction.
Prompt for the coding agent
Inspect the existing mining command path in:

- shipCopilotParser.ts
- copilotFlightPlanner.ts
- copilotPlanner.ts
- Mining reducer/action types
- copilotSession.ts
  The NLU architecture is already in place. Complete the mining experience using existing infrastructure.
  Required utterances
  Support:
- "Mine iron"
- "Start mining iron"
- "I want to mine iron"
- "Mine some iron"
- "Mine the element iron"
- "What can I mine here?"
- "Can you mine iron?"
  The last two are questions, not execution requests.
  Missing element behavior
  If the user says:
  Mine

StarBot should respond:
Which element would you like to mine?

If the game exposes available local elements, show those options.

When the player responds:
Iron

Resolve it as the answer to the current mining follow-up.

Use the existing conversational context/reference-resolution mechanism. Do not build a second conversation state system.
Important edge cases

- Clear the pending mining question if the user changes topic.
- Clear it if the user cancels.
- Revalidate the element when the answer arrives.
- Ask for clarification if multiple elements are plausible.
- Explain if the element is unavailable.
- Never substitute a different element silently.
  Execution policy
  A fully resolved, valid mining command executes without confirmation.

It must still pass through the normal planner and reducer-preview validation.
Acceptance criteria

- Missing-element follow-up works.
- One-word element response resolves correctly.
- Ambiguous element asks for clarification.
- Unavailable element is rejected.
- Valid mining executes once without confirmation.
- Questions, negation, and conditional forms do not execute.

PR 4 — Universal fuzzy matching for named game entities
P1 — broad usability improvement
Purpose: Make entity resolution consistent across the entire game.
Prompt for the coding agent
Inspect copilotMatch.ts, the entity extraction implementation, and every existing target resolver.

The existing matching implementation is already in place. Extend it consistently rather than writing new fuzzy algorithms.

Support fuzzy matching for:

- Star systems.
- Stars.
- Planets and celestial bodies.
- People/NPCs, if represented.
- Contracts.
- Elements/resources.
- Space bases/stations, if represented.
  Requirements

1. Match canonical display names and supported aliases.
2. Normalize case, punctuation, spacing, and harmless apostrophe differences.
3. Keep entity types distinct.
4. Rank candidates deterministically.
5. Ask for clarification when candidates are ambiguous.
6. Respect discovery and visibility restrictions.
7. Do not reveal hidden candidates through error messages or suggestions.
8. Avoid overly aggressive matching of command verbs.
   Suggested implementation
   interface NamedEntityCandidate {
   id: string;
   canonicalName: string;
   entityType: CopilotEntityType;
   aliases?: readonly string[];
   isVisible: boolean;
   }

type EntityResolution<T> =
| { kind: "matched"; entity: T; confidence: number }
| { kind: "ambiguous"; candidates: readonly T[] }
| { kind: "not-found" }
| { kind: "not-visible" };

Adapt this to existing types and delegate scoring to copilotMatch.ts.
Acceptance criteria
Test every entity type with:

- Exact matches.
- Prefix matches.
- Typographical errors.
- Speech-to-text variations.
- Aliases.
- Same-name collisions.
- Ambiguous near-matches.
- Hidden entities.
  Expand the existing utterance benchmark with misspellings and realistic transcription errors.

PR 5 — System, star, and body inspection
P1 — exploration information
Purpose: Support questions such as:
What's at system/star:moon?

Prompt for the coding agent
Inspect the game data model and existing read-only information planners.

Implement a read-only system/star/body inspection intent.

Support natural-language forms:

- "What's at [system]?"
- "What's in [system]?"
- "Tell me about [star]"
- "What's at system/star:moon?"
- "What planets are here?"
- "Is there a space base here?"
- "What contracts are available here?"
- "What elements are for sale?"
  The system/star:moon example is a user-facing locator format. Inspect the actual game identifiers and location syntax before implementing it. Do not assume it is already a canonical ID format.
  System-level inspection should include
  Where supported and visible:
- Known elements/resources.
- Planet/body count.
- Star count.
- Space base presence/details.
- Available contracts.
- Elements/resources for sale.
  Star/body-level inspection
  Return relevant local details supported by the game model.
  Critical rules
- Clearly distinguish known/discovered counts from total generated counts.
- Do not reveal undiscovered bodies.
- Do not reveal unscanned resources.
- Do not expose hidden contracts.
- Do not confuse resources present in a system with resources actually for sale.
- Use actual market/base inventory.
- Keep responses concise, with follow-up drill-down available.
  Acceptance criteria
- System, star, and body locator forms work.
- Counts are accurate and respect discovery.
- Contract and base details match the authoritative state.
- For-sale elements come from real inventory.
- Ambiguous targets trigger clarification.
- No hidden information leaks.
- Queries require no confirmation.

PR 6 — Detailed space-probe status and history
P1 — meaningful information feature
Purpose: Turn the existing probe status command into a useful information and drill-down system.
Prompt for the coding agent
Inspect the probe model, probe actions/reducers, probe result storage, and the existing response in copilotInfoPlanner.ts.

Support:

- "Probe status"
- "Show my probes"
- "Status of probe 2"
- "What has probe 2 found?"
- "Where has this probe been?"
- "How much fuel does probe 2 have left?"
  Probe information
  For each probe, expose the information the game actually stores:
- Current status.
- Current or last-known location.
- Visited locations/route history, if persisted.
- Discoveries/findings.
- Remaining fuel, if modeled.
- Current task.
- Remaining operation time, if modeled.
  If a field is not tracked, say so honestly.

Do not fabricate history or reconstruct it from incomplete information.

If the engine currently discards important probe history, identify the smallest required state-model change and keep it separate from presentation logic.
Interaction model
First show a concise summary of all probes.

Then allow drill-down:
What has probe 2 found?

Where has probe 2 been?

Resolve references using the existing entity/context system.
Acceptance criteria

- No probes, one probe, multiple probes.
- Probe selection works.
- Ambiguous references trigger clarification.
- History and discoveries match stored data.
- Fuel values and units are correct.
- Hidden findings remain hidden.
- All probe queries are read-only.

PR 7 — Always-present contextual command suggestions
P1 — discoverability
Purpose: Give the player a choose-your-own-adventure interface to StarBot's capabilities.
Prompt for the coding agent
Implement a screen-/phase-aware set of valid next actions that StarBot can present to the player.

The requirement is that the player should always have an idea of what they can do next.

Do not hardcode an independent command list in ChatTab.tsx.

Derive suggestions from the canonical intent/command catalog and current game context.
Requirements

1. Build a pure function returning valid user-facing suggestions.
2. Filter actions using the same availability and validation rules as real commands.
3. Present a compact list, typically 3–5 suggestions.
4. Include natural-language examples, not internal command names.
5. Update suggestions when game state or screen changes.
6. Allow tapping a suggestion to submit it through the normal chat input/session path.
7. Include questions and advice suggestions where appropriate.
8. Never advertise an action unavailable due to phase, resources, equipment, route locks, or other constraints.
9. Tapping a suggestion must not bypass parsing, planning, validation, or confirmation.
10. Keep the UI compact and usable on iPhone.
    Example suggestions
    In an exploration context:

- "What's in this system?"
- "Check my cargo."
- "Scan this system."
- "What should I do next?"
  During mining:
- "What's my mining status?"
- "How much iron have I collected?"
- "What else can I mine here?"
  At a space base:
- "What contracts are available?"
- "What elements are for sale?"
- "Show my cargo."
  Suggested implementation
  interface CopilotSuggestedAction {
  id: string;
  label: string;
  exampleUtterance: string;
  category: "question" | "read-only" | "action" | "advice";
  }

function getSuggestedActions(
state: Readonly<GameState>,
context: CopilotContext
): readonly CopilotSuggestedAction[] {
// Derive from canonical intent definitions.
}

Acceptance criteria

- Suggestions exist for every major screen/phase.
- No invalid commands are suggested.
- Suggestions update when state changes.
- Tapping submits through the existing chat path.
- Accessible controls and focus behavior.
- Good usability on narrow iPhone screens.

PR 8 — Contextual help, examples, and parser-error recovery
P1 — teachability
Purpose: Demonstrate the depth of StarBot's supported natural language and help users recover when it doesn't understand something.
Prompt for the coding agent
Extend the existing help intent and parser-error response path.

Do not create a second command registry.
Explicit help requests
Support:

- "Help"
- "What can I say?"
- "Show examples"
- "How do I use StarBot?"
- "What commands do you understand?"
  Return a concise introduction and grouped examples relevant to the current screen.
  Demonstrate sophisticated commands
  Include at least one rich example that the actual parser supports.

For example:
What can I do here, and which nearby planet has the most known resources?

Only use this if both parts are genuinely implemented. Otherwise choose a complex example from the real supported intent catalog.

The point is to demonstrate StarBot's capabilities without advertising unsupported syntax.
Parser-error recovery
When StarBot cannot interpret an utterance:

1. Explain what it understood, if anything.
2. Identify what is missing or ambiguous.
3. Give one or two relevant example phrases.
4. Prefer examples valid for the current phase.
5. Do not expose parser internals, debug traces, or confidence scores.
6. Never turn an uncertain utterance into an executable action.
   Important UX rule
   Do not show a giant help response every time the parser fails.

A simple, friendly recovery is usually better:
I'm not quite sure which element you mean. You can ask me what elements are available here, or try something like "Mine iron."

Acceptance criteria

- Help aliases work.
- Examples are generated from actual supported intents.
- Help respects current game phase and visibility.
- Unknown, missing, ambiguous, and invalid-phase requests get distinct recovery.
- No unsupported examples are advertised.
- Questions are never described as invalid commands.

PR 9 — Time-aware greetings
P2 — polish
Purpose: Make greetings feel natural using the player's local time.
Prompt for the coding agent
Add local-time-aware greetings using standard browser JavaScript APIs.

Do not add a server dependency or transmit local-time information.
Requirements
Use:
new Date()
Intl.DateTimeFormat().resolvedOptions().timeZone

Support:

- Good morning.
- Good afternoon.
- Good evening.
- Good night.
  Use local time, not UTC.

Do not greet the player with a time-of-day phrase on every message. Use it for greetings and introductions, or optionally the first greeting in a session.

Handle missing/invalid time-zone information gracefully.

Inject the clock for deterministic testing.
Suggested implementation
type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

interface LocalTimeContext {
now: Date;
timeZone: string | null;
timeOfDay: TimeOfDay;
}

function getLocalTimeContext(now: Date): LocalTimeContext {
const hour = now.getHours();

return {
now,
timeZone:
Intl.DateTimeFormat().resolvedOptions().timeZone || null,

    timeOfDay:
      hour >= 5 && hour < 12 ? "morning" :
      hour >= 12 && hour < 17 ? "afternoon" :
      hour >= 17 && hour < 21 ? "evening" :
      "night",

};
}

The hour boundaries are defaults; adjust them if product behavior suggests otherwise.
Acceptance criteria

- Morning, afternoon, evening, and night tests.
- Local time zone used.
- Clock injectable.
- No repeated greeting spam.
- No network calls or tracking.

PR 10 — Integrate solver oracle for "What should I do next?"
P1/P2 — major player-value feature
Purpose: Give StarBot the ability to offer meaningful hints based on the existing deterministic solver.
Prompt for the coding agent
Inspect the existing solver oracle, its input/output contract, state assumptions, and tests.

Integrate the existing solver with StarBot's natural-language advice intent.

Do not implement a second solver.

Do not let the solver dispatch actions or mutate game state.
Supported utterances

- "What should I do next?"
- "What should I do?"
- "I'm stuck."
- "Give me a hint."
- "What's the best next move?"
- "How can I make progress?"
  Requirements

1. Add a read-only advice path to the existing solver.
2. Return a concise player-facing hint.
3. Explain why the action is useful.
4. Respect current phase, resources, and action availability.
5. Validate suggested actions through the normal planner before presenting them as executable.
6. Never automatically execute the suggested action.
7. Never expose hidden state or future random generation.
8. If the solver cannot solve the state, say so and offer useful alternatives.
9. Keep computation bounded.
10. Use an existing worker/asynchronous boundary if solver execution is expensive.
    Progressive hint levels
    Where the solver supports it, provide:
11. Gentle nudge: Broad direction.
12. Specific hint: Narrower guidance.
13. Explicit next action: A concrete recommended command.
    For example:
    Gentle hint: You may want to investigate the resources available in this system.

Specific hint: Check whether the nearby planet contains iron.

Explicit hint: Try asking me to scan the nearby planet.

Do not reveal information the player has not discovered.
Suggested implementation
type HintLevel = "gentle" | "specific" | "explicit";

interface CopilotHint {
text: string;
rationale?: string;
suggestedUtterance?: string;
level: HintLevel;
}

interface CopilotAdvisor {
getNextHint(
state: Readonly<GameState>,
visibility: CopilotVisibilityContext,
level?: HintLevel
): CopilotHint | null;
}

Adapt to actual solver types.
Acceptance criteria

- Solvable state returns useful advice.
- Unsolvable state returns a graceful fallback.
- Advice is valid for the current state and phase.
- No mutation or dispatch occurs.
- No hidden-state leakage.
- Deterministic tests verify output.
- Performance is measured.
- Suggested commands work through the normal parser/planner path.

PR 11 — Copy current chat log to clipboard
P2 — small independent feature
Purpose: Let the player copy the current conversation for sharing, debugging, or external analysis.
Prompt for the coding agent
Implement a user-facing "copy chat log" command and corresponding UI affordance.

Reuse the transcript already stored in copilotSession.ts.
Supported utterances

- "Copy this chat."
- "Copy the chat log."
- "Copy our conversation."
- "Export this transcript."
  Requirements

1. Read the current session transcript.
2. Format it as readable plain text.
3. Include speaker labels.
4. Include timestamps only if they already exist.
5. Use navigator.clipboard.writeText.
6. Handle browser permission and secure-context restrictions.
7. Provide a clear success or failure response.
8. Never claim copying succeeded before the clipboard operation resolves.
9. Provide a selectable-text fallback if clipboard access is unavailable.
10. Do not include parser traces, debug data, hidden game state, or internal metadata.
    iOS considerations
    Test this on iOS Safari and the installed PWA.

Clipboard operations should occur in a user-initiated interaction and should handle rejection gracefully.
Acceptance criteria

- Transcript order and speaker labels correct.
- Empty transcript handled.
- Clipboard success and failure paths tested.
- Unsupported API fallback works.
- No game-state mutation.
- No accidental inclusion of internal/debug content.

PR 12 — Deterministic test for every supported StarBot command
P1 — quality gate
Purpose: Ensure every supported chat command has deterministic test coverage.
Prompt for the coding agent
Create a deterministic test suite that verifies every supported StarBot command and representative natural-language prompt.

Inspect the existing semantic intent catalog, parser, planners, and benchmark corpus.

Do not create a second command registry if the existing catalog can provide the source of truth.
Requirements
Every supported intent must have:

- At least one valid utterance.
- Expected speech act.
- Expected intent.
- Expected entity extraction.
- Expected entity resolution.
- Expected phase compatibility.
- Expected planner result.
- Expected read-only/mutation policy.
- Expected confirmation behavior.
- Expected clarification/fallback behavior where relevant.
  Also include negative cases:
- Question vs command.
- Negation.
- Conditional.
- Missing target.
- Ambiguous target.
- Unavailable phase.
- Insufficient resources.
  Suggested test data
  interface CopilotCommandCase {
  id: string;
  utterance: string;
  expectedIntent: CopilotIntentId;
  expectedSpeechAct: CopilotSpeechAct;
  expectedResolution?: "matched" | "clarification" | "not-found";
  expectedPolicy:
  | "read-only"
  | "execute-without-confirmation"
  | "requires-confirmation"
  | "not-executable";
  fixtureId: string;
  }

Adapt this to the current catalog and test framework.
Important requirement
A new intent must not be added without corresponding test cases.

Prefer compile-time or CI coverage enforcement.

Test the complete deterministic path where possible:

utterance → parse → intent → entity resolution → plan → session policy

Do not test only the parser output.
Acceptance criteria

- Every supported catalog intent has at least one positive test.
- Complex intents have negative/ambiguity tests.
- Missing test coverage fails CI.
- Test output identifies uncovered intents.
- No flaky tests.
- Existing 500+ utterance benchmark remains in place.

PR 13 — Prove the game can be won through chat alone across 10 seeds
P0 — release confidence gate
Purpose: Prove that StarBot is not merely a command parser, but a complete playable interface for the game.
Prompt for the coding agent
Build a deterministic solver-style end-to-end test that wins a complete game for ten different fixed seeds using only information and actions available through the StarBot chat interface.

This is an integration test of the entire chat-based game experience.
The test agent may

- Submit natural-language messages to StarBot.
- Read StarBot's user-facing responses.
- Answer StarBot follow-up questions.
- Submit commands suggested by StarBot.
- Ask status, help, inspection, and advice questions.
  The test agent may NOT
- Read internal game state to decide what to do.
- Dispatch GameAction directly.
- Call internal planners to choose actions.
- Read undiscovered systems or hidden map data.
- Call the solver oracle directly to obtain hidden strategy.
- Inspect random-generation internals.
  The only permitted direct game-state inspection is the final terminal win/loss assertion.
  Test design

1. Choose ten fixed, documented seeds.
2. Start a fresh game for each seed.
3. Use the chat interface as the only player interaction mechanism.
4. Ask status and goals.
5. Ask "What should I do next?" when appropriate.
6. Inspect systems, stars, planets, bases, contracts, resources, and probes through chat.
7. Respond to clarifying questions.
8. Execute actions only through chat.
9. Record a transcript for each seed.
10. Set a maximum turn/action budget to catch loops.
11. Verify all ten seeds reach the game's terminal win state.
    Critical anti-cheating requirements
    The test harness must ensure:

- The strategy agent never receives GameState.
- The strategy agent cannot dispatch GameAction.
- The strategy agent cannot invoke planners.
- The strategy agent cannot invoke the solver outside the public chat-facing advice path.
- Hidden state cannot be accessed through test helpers.
- Every decision is based on chat output or a submitted chat command.
  The game engine may inspect the final win condition to determine whether the test succeeded.
  Failure reporting
  For any failed seed, report:
- Seed.
- Transcript.
- Last user-facing StarBot response.
- Failure category.
- Whether the problem was missing information, missing command, invalid action, or solver/advisor limitation.
  Acceptance criteria
- All ten fixed seeds are won.
- No direct game-action dispatch by the strategy agent.
- No hidden-state access.
- Transcripts retained on failure.
- Action budgets prevent infinite loops.
- Runs are deterministic.
- Any missing capability becomes a follow-up PR rather than weakening the test rules.

PR 14 — Arc Welder mini-game integration
P2 — scope investigation
Purpose: Ensure StarBot understands and can help with the Arc Welder mini-game without bypassing its mechanics.
Prompt for the coding agent
Investigate the existing Arc Welder mini-game before making changes.

Determine:

- Where it is implemented.
- How it is entered and exited.
- Which game-state fields represent its state.
- Which actions/reducers control it.
- Whether it is currently playable through the UI.
- Whether StarBot should explain it, launch it, provide hints, report status, or help play it.
  Do not invent mechanics.

Write a short architecture note in the PR description before implementation.
Possible integration
Implement only what the existing game supports:

1. Explain what Arc Welder is.
2. Explain its actual mechanics and rules.
3. Expose a valid way to enter or launch it, if one exists.
4. Provide read-only status if its state supports that.
5. Offer hints if the game mechanics and state make this possible.
6. Keep the mini-game UI as the interaction surface for timing-sensitive or interactive mechanics.
   Do not force every mechanic into chat.

Do not let StarBot bypass the mini-game's rules, timers, scoring, or reducers.
Acceptance criteria

- Existing mini-game behavior unchanged.
- StarBot accurately explains real mechanics.
- Any launch/action command uses normal validation.
- Chat cannot bypass mini-game rules.
- Tests cover supported interactions.

3. Recommended implementation order
   The order below balances dependencies, risk, and user-visible improvements.
   Order PR Priority Outcome
   1 PR 1 P0 Conversational behavior, greetings, confirmation policy
   2 PR 2 P0 Phase-aware status
   3 PR 3 P0 Complete mining interaction
   4 PR 4 P1 Fuzzy matching across named entities
   5 PR 5 P1 System/star/body inspection
   6 PR 6 P1 Detailed probe status
   7 PR 7 P1 Contextual choose-your-own-adventure suggestions
   8 PR 8 P1 Contextual help and parser-error recovery
   9 PR 9 P2 Time-aware greetings
   10 PR 10 P1/P2 Solver-oracle advice
   11 PR 11 P2 Copy chat log
   12 PR 12 P1 quality gate Deterministic coverage for every command
   13 PR 13 P0 release gate Ten-seed chat-only solvability
   14 PR 14 P2 Arc Welder integration

Dependency notes

- PR 1 should come first because it establishes the interaction and confirmation rules.
- PR 2 can be implemented independently after PR 1.
- PR 3 depends on PR 1's mining policy.
- PR 4 should precede PR 5 and PR 6 if those features need fuzzy entity resolution.
- PR 7 and PR 8 should share the existing intent catalog.
- PR 9 is independent and can be deferred.
- PR 10 requires understanding the existing solver oracle. It can proceed once its adapter contract is clear.
- PR 12 should be updated incrementally as each feature is added, even though its full coverage gate comes later.
- PR 13 depends on all capabilities needed to complete a game through chat. Do not weaken the test if it fails.
- PR 14 can be developed independently if Arc Welder is not required for the main game loop.

4. Cross-PR definition of done
   Every implementing agent must:
1. Inspect existing code, types, and tests before editing.
1. Extend existing architecture rather than duplicate it.
1. Include unit tests and regression tests.
1. Keep natural-language questions welcome.
1. Preserve negation, conditionals, uncertainty, and ambiguity protections.
1. Keep read-only queries free of confirmation.
1. Remove confirmation only from valid, fully resolved mining commands, not unrelated mutations.
1. Keep mutations flowing through existing planners and reducer-preview validation.
1. Respect phase, resource, visibility, route-lock, and reducer rules.
1. Prevent hidden-state leakage in responses, fuzzy matching, suggestions, help, and solver hints.
1. Keep user-facing language friendly and concise.
1. Avoid new dependencies unless justified.
1. Update the existing prompt tests and benchmark corpus.
1. Avoid unrelated refactors and file moves.
1. Do not implement speculative game mechanics.

1. Recommended release gates
   Before considering this second phase complete:

- [ ] Existing tests and the original NLU benchmark pass.
- [ ] Every supported intent has deterministic prompt coverage.
- [ ] No unsafe execution regressions for questions, negation, conditionals, or ambiguous entities.
- [ ] Read-only commands never create pending proposals.
- [ ] Valid mining commands work without confirmation but still pass normal validation.
- [ ] Status is contextual to the current game phase.
- [ ] System inspection respects fog of war.
- [ ] Probe status exposes only real stored information.
- [ ] Contextual suggestions never advertise unavailable actions.
- [ ] Help examples are all genuinely supported.
- [ ] Solver hints never mutate state or leak hidden information.
- [ ] Ten fixed seeds are won using only the chat interface.
- [ ] Arc Welder behavior remains correct.
      My recommendation: Treat PRs 1–8 as the core usability release, PR 10 as the biggest strategic feature, and PR 13 as the ultimate acceptance test. PR 13 is especially valuable because it will expose gaps that individual parser tests cannot catch: missing information, awkward follow-ups, poor advice, and commands that technically parse but don't help a player finish the game.

Future work

Deferred on purpose. None of these blocks the phases above, and each names the PR that owns it when the plan already says so.

- Locator "Luna in Sol". "Sol: Luna" and "sol-luna" resolve to the body; the "body in system" phrasing does not. It belongs with entity word order (PR 12).
- Price drill-down. "What does iron cost at Sol?" is not answered. The market reply counts quoted elements and the ones new to the Codex, and nothing more.
- Wrong target on an action verb. "Scan Ghost" scans the current system when Ghost is unknown. A rule for an unnamed target would also refuse "Check status", so it needs its own design (PR 8).
- Misspelled command verbs ("stauts", "landd", "sel iron"). Owner: PR 8.
- Vague targets ("that planet", "the closest one"). Not resolved; StarBot asks which one or refuses.

Open decision

- Revealed systems are known before a visit: their names, body names, planets, moons and safety. Minerals, spectral hints, the market and the jobs wait for a visit, and the reply says so. Revisit this if playtesting shows the body list gives too much away, or too little to act on.
