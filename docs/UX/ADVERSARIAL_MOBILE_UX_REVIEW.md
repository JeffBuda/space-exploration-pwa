# Space Exploration PWA — Adversarial Mobile UX Review

## Prioritized user stories and sequential AI implementation prompts

**Review basis**

- 13 iPhone screenshots in `Photos-1-001.zip` (`IMG_1107.PNG` through `IMG_1119.PNG`). The visible flow includes the Sol system hub, map/route planning, welcome-back modal, Sol and Joule spaceports, transit, orbital scan, scan result, landing result, mining, and a new-element discovery.
- The `GameState` / `GameAction` / reducer excerpt supplied with this request.
- Current public repository documentation and engine types/handlers, used to resolve flow details where the supplied excerpt delegates behavior to other modules.

**Review scope and limitations**

This is a review of the screens shown, not a full audit of every game screen. The screenshots do not show the market, job board, pirate loss, install gate, or Codex victory screens. I have not inferred their visual design. Where a UI label's exact mechanic is not visible in the screenshots, the prompts require the implementation agent to inspect the existing selector/read-model and action wiring before changing the label or behavior.

The central design principle is: **make the next legitimate game action obvious, explain its cost and consequence, and never let the presentation become a second game engine.** Preserve the pure reducer as the source of truth.

---

## 1. Executive assessment

The game has a strong, coherent foundation: a persistent spacefaring loop, a compact HUD, a consistent bottom navigation bar, a clear visual identity, and distinct contexts for system navigation, spaceports, travel, scanning, landing, mining, and discovery. The cyan primary-action treatment generally creates a recognizable action hierarchy.

The adversarial concern is not that the screens are unattractive. It is that **the interface sometimes makes the player infer the relationship between the current phase, the recommended objective, and the primary button**. That is especially costly in a state-machine-driven game: a player can be technically allowed to take an action while still not understanding whether it advances the intended loop, spends energy, commits a route, or leaves a useful activity behind.

### Highest-impact findings

| Priority | Finding                                                                           | Evidence in screenshots                                                                                                                                                                           | Player impact                                                                                                           |
| -------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **P0**   | Fixed chrome and map controls compete for the same vertical space                 | `IMG_1108`, `IMG_1110`, `IMG_1114`: the route summary card is visibly cut off by the fixed bottom action row; map node labels and distance labels crowd one another                               | Important route/risk information is harder to inspect exactly when the player is making a costly travel decision        |
| **P0**   | The recommended next objective and the most prominent action can disagree         | `IMG_1107`: the `NEXT Scan Sol b` strip recommends a scan, while `Continue Route → Joule` is the dominant cyan action                                                                             | Players can skip the apparent objective without understanding whether that is intended or advantageous                  |
| **P1**   | Map planning has several action concepts without enough explanation               | `IMG_1108`, `IMG_1110`, `IMG_1114`: `Set course`, `Clear`, and `Begin Transit` appear in different combinations; `1 unexplored lane` is shown without an immediate explanation of its consequence | Players may confuse selecting a route, saving/setting it, and actually departing; risk is visible but not interpretable |
| **P1**   | Scan instructions and the visible primary control use different verbs             | `IMG_1115`: copy says “Tap Scan”; primary button says `Play`; keyboard instructions mention Space/Enter on a phone                                                                                | The first interaction in a minigame is needlessly ambiguous and the instruction set is not phone-first                  |
| **P1**   | Transit contains a placeholder and an unclear speed-up control                    | `IMG_1112`: `Joule Details ???`; `Tap to go faster x1` does not explain what the multiplier means                                                                                                 | The idle wait screen feels unfinished and the player cannot confidently predict what tapping changes                    |
| **P1**   | Minigame results describe performance but not enough game-state consequence       | `IMG_1116`, `IMG_1117`: generic `You won` / `OK`, followed by large unused space                                                                                                                  | Players see that they succeeded but not what has now become possible or what the best next move is                      |
| **P1**   | Mining exposes several values without explaining their relationship               | `IMG_1118`: `0 units held`, `0 EN/m (Mining)`, a cycle timer, and `New / rare / 5m` appear together                                                                                               | Players must guess what is being mined, when cargo will change, and whether mining costs energy                         |
| **P2**   | The discovery reward is visually strong but weakly connected to the next decision | `IMG_1119`: `Keep mining` and `Next hint: Zn at Sol · 14 EN` compete without explaining why the player should stay or move                                                                        | The reward moment does not fully convert discovery into a confident follow-up decision                                  |
| **P2**   | Some global labels and badges assume too much domain knowledge                    | HUD (`CR`, energy fraction, `3/118`), bottom nav (`Hold`), port badge (`115 for Codex`), and `4` on Comms                                                                                         | New or returning players may know that something is important without knowing what the number means                     |

### Flow interpretation from the state machine

The current type and handler code supports this broad journey:

1. `INSTALL_GATE` completes into `SPACEPORT_WELCOME` for a new run or `STAR_SYSTEM_HUB` for an existing run.
2. From `STAR_SYSTEM_HUB`, selecting a body enters `ORBITING_BODY`.
3. `START_OR_ADVANCE_SCAN` starts the registered body-scan minigame for an unscanned body; a previously scanned body remains in orbit.
4. `APPROACH_LANDING` is valid only after a body has been selected and scanned; the landing minigame determines the result.
5. A successful landing leads into `LANDED_MINING`; mining progression is advanced by the engine's tick/mining handlers.
6. From a hub or spaceport, a valid, affordable route can engage warp into `IN_TRANSIT`. Travel ticks, offline progression, energy regeneration, probes, and contracts are engine-owned.
7. Spaceport welcome can lead to the market/job board, or undock back to the system hub. The current action rules also allow engaging warp directly from `SPACEPORT_WELCOME`.
8. Minigame results are held until `MINIGAME_ACKNOWLEDGE_RESULT`; that acknowledgement applies the registered win/loss effect. The UI must not apply the result early or apply it twice.

The game is explicitly designed around short check-ins and the scan → mine → trade/contracts → warp loop. That should remain the organizing principle for the UI, rather than turning every screen into a dashboard of equally weighted options.

**Important source consistency check:** the reducer comment supplied in the request says “12 canonical `GamePhase` states,” but the current public `GamePhase` union lists 11 literals. Verify whether this is a stale comment or a missing phase before writing phase-count assertions. Do not invent a twelfth phase as part of a UX change.

---

## 2. Implementation rules for every prompt

Every prompt below is intended to be one focused PR, applied in order. Give the coding agent the relevant screenshots and ask it to inspect the existing components, read models, selectors, action dispatchers, and tests before editing.

**Non-negotiable constraints**

- `src/engine` remains the source of truth for game state, costs, timers, transition guards, minigame outcomes, mining, discoveries, offline catch-up, and route validity.
- Do not introduce UI-owned timers, random numbers, energy calculations, minigame judging, fake discoveries, or duplicate phase logic.
- Prefer existing playkit/read-model/selector output. If a needed fact is not exposed, identify the source and add the smallest appropriate read-model change rather than re-deriving it inside a component.
- Dispatch existing `GameAction` values. Do not create a new action or phase merely to simplify presentation.
- Preserve deterministic behavior, seeded minigame replay, pending-result acknowledgement semantics, and existing save compatibility.
- Reuse the repository's elemental components and semantic design tokens. Do not add raw buttons or one-off badge markup where the design system already has a primitive.
- Add component-level tests and Storybook coverage for changed states. Add geometry assertions for visibility/overlap; use a small number of Playwright journeys for cross-screen behavior rather than making every layout check a slow end-to-end test.
- Keep changes narrow. Do not redesign desktop as part of these mobile-focused PRs unless a shared primitive requires a desktop regression check.

---

# 3. Sequential AI implementation prompts

## UX-01 — Guarantee a usable iPhone viewport and eliminate occluded controls

**Priority:** P0 — foundational layout defect  
**User story:** As a player on an iPhone, I can see and reach every important control and decision detail without the app shell scrolling underneath fixed chrome or controls covering one another.

**Screens to use:** `IMG_1107`, `IMG_1108`, `IMG_1110`, `IMG_1111`, `IMG_1112`, `IMG_1114`, `IMG_1115`, `IMG_1118`.

**What the screenshots expose**

- The map's route summary is partially obscured by the fixed action row in the route-planning screenshots.
- The map screen has a header, tab/control rows, a large map viewport, route summary, action row, and bottom navigation all competing for a phone-height viewport.
- The app's bottom navigation and action rail need a clear, predictable relationship to the iOS safe area.

**AI prompt**

```text
Implement UX-01 as one focused PR: harden the mobile app shell and map-sheet layout so no actionable control or decision-critical text is clipped, overlapped, or hidden behind fixed chrome.

First inspect the current app shell, viewport/safe-area CSS, bottom navigation, phase action rail, Map modal/sheet, and existing geometry tests. Reproduce the supplied iPhone screenshots at the repository's 390x844 reference viewport before changing anything.

Requirements:
1. Establish one intentional vertical layout contract for the app: safe-area-aware top HUD, flexible content region, optional phase action region, and bottom navigation. Use dynamic viewport sizing and safe-area insets rather than assuming a fixed browser height.
2. Keep the app shell itself from creating accidental page-level vertical scrolling. When content genuinely exceeds the available height, make the correct inner region scrollable and keep its scroll affordance discoverable.
3. Ensure the Map sheet's route summary, risk/status badges, Set course/Clear/Begin Transit controls, and bottom navigation do not overlap. The route summary must be fully readable above the action row, not merely partially visible as in IMG_1108/IMG_1110/IMG_1114.
4. Account for the iOS standalone PWA safe area and browser viewport changes. Do not hard-code a single top or bottom pixel offset.
5. Preserve touch target sizes and existing desktop layout behavior.
6. Do not solve clipping by shrinking all text or controls until they are difficult to use. Reallocate space, collapse secondary controls appropriately, or use a deliberate internal scroll region.

Acceptance criteria:
- Add geometry tests for the system hub, spaceport, transit, minigame prompt/result, mining, and map sheet.
- At 390x844, no primary action, route warning, or route-cost summary is clipped or covered by another element.
- Verify at least 320x568, 375x667, 390x844, and 430x932; include a short-height test where the inner content must scroll.
- Assert the document/app shell does not gain accidental page scroll while internal sheet scrolling still works.
- Check safe-area padding at the bottom navigation and fixed action rail.
- Add or update Storybook stories for short and tall viewport states.
- Run the existing component, geometry, lint, typecheck, and production build gates.

Do not change game rules, GamePhase transitions, action costs, or the reducer. Report any existing overlap found outside the screens named above, but keep this PR scoped to the shared layout contract and map clipping.
```

## UX-02 — Make the recommended next action and primary CTA agree

**Priority:** P0 — core progression clarity  
**User story:** As a player returning to the game, I can tell what the best next action is and start it directly; optional navigation does not visually masquerade as the required objective.

**Screens to use:** `IMG_1107`, `IMG_1111`, `IMG_1113`, `IMG_1115`, `IMG_1118`, `IMG_1119`.

**What the screenshots expose**

- On the Sol hub, the `NEXT Scan Sol b` strip recommends scanning, while `Continue Route → Joule` receives the strongest visual emphasis.
- The spaceport has meaningful alternatives: scan/explore by undocking, or continue a plotted route. The screen needs to communicate which one advances the current recommendation.
- The same `NEXT` strip remains visible across multiple phases, but it is not always clear whether it is a status line, a recommendation, or an actionable control.

**AI prompt**

```text
Implement UX-02 as one focused PR: make the game's recommended next objective, its explanation, and the phase's primary action form one coherent decision.

Inspect the existing next-action/goal read models, StarBot/playkit intents, objective strip, phase action components, and all relevant tests before implementing. Reuse the current recommendation logic; do not invent a new objective algorithm in React.

Requirements:
1. Define a clear presentation contract for the recommendation: objective title, why it is recommended, relevant target, and the valid action available from the current GamePhase.
2. If the current recommendation is Scan Sol b while the player is in STAR_SYSTEM_HUB, the most prominent action must make starting that scan obvious. A `Continue Route` option may remain available, but it must be visually secondary unless the existing recommendation/read model says travel is the best next move.
3. If the player is in SPACEPORT_WELCOME and the recommended action is to scan a local body, explain that `Undock to System Orbit` is the required step before scanning. If the player instead chooses a valid planned route, label it as a distinct travel choice and show its destination/energy cost.
4. On ORBITING_BODY, MINIGAME, LANDED_MINING, and IN_TRANSIT, present only actions valid for that phase. Do not display a suggested action that cannot be performed from the current state.
5. Make it obvious whether the NEXT strip is tappable. If it is only descriptive, style it as a status/recommendation. If it is actionable, make the entire affordance keyboard- and screen-reader-operable and dispatch the existing action.
6. Keep secondary actions available without giving them equal emphasis. Avoid adding extra buttons just to expose every possible action.

Acceptance criteria:
- Add a phase-by-phase test matrix covering INSTALL_GATE, STAR_SYSTEM_HUB, SPACEPORT_WELCOME, SPACEPORT_MARKET, SPACEPORT_JOB_BOARD, IN_TRANSIT, PIRATE_LOSS, ORBITING_BODY, MINIGAME, LANDED_MINING, and CODEX_VICTORY (use the actual current GamePhase union and resolve the documented 11-versus-12 discrepancy separately; do not assume a missing phase).
- For every displayed primary action, assert that its existing action is valid from that state and its disabled reason is understandable.
- Add regression tests proving that a recommended scan does not visually compete with an unrelated warp CTA.
- Preserve all optional routes and services; this is a hierarchy and explanation change, not a restriction on player choice.

Do not change the reducer's transition rules, recommendation scoring, energy costs, or route validity. If the current read model cannot express the required recommendation/action pair, propose the smallest engine/playkit read-model extension and test it independently.
```

## UX-03 — Make route planning explain selection, commitment, cost, and risk

**Priority:** P1 — high-consequence decision clarity  
**User story:** As a player planning a warp, I understand the route I selected, what `Set course` means, what `Begin Transit` will do, how much energy is needed now, and what an unexplored or dangerous lane means.

**Screens to use:** `IMG_1108`, `IMG_1110`, `IMG_1114`.

**What the screenshots expose**

- `Set course`, `Clear`, and `Begin Transit` appear in combinations that are not self-explanatory.
- The route summary is visually crowded by the action row and by nodes/labels on the map.
- `1 unexplored lane` is a warning, but the immediate consequence is not described on the screen.
- A route summary such as `7 EN` can be mistaken for the entire route cost even though the reducer engages one hop at a time and charges the first leg when departing.

**AI prompt**

```text
Implement UX-03 as one focused PR: make map route planning understandable and collision-free without changing route-engine behavior.

Inspect the map interaction model and the dispatch wiring for PLOT_ROUTE_NODE, TAP_ROUTE_NODE, CLEAR_ROUTE, SAVE_ROUTE_SLOT, LOAD_ROUTE_SLOT, and ENGAGE_WARP. Determine exactly what the current `Set course` button does before renaming or rearranging it. Inspect route read models and the handler that validates an anchored route and charges first-leg energy.

Requirements:
1. Present the route as an explicit sequence: selecting/planning stops, setting or saving the course (if that is the actual operation), then beginning transit. Use labels that match the real action semantics.
2. Distinguish the immediate first-hop energy cost from any total-route estimate. If only the first-hop cost is authoritative at departure, label it clearly. Do not show a guessed total.
3. Explain safe, known-clear, unknown/unexplored, and known-pirate lane statuses with concise, contextual copy. A warning must say what is unknown or risky, not just show a yellow badge.
4. Show the reason `Begin Transit` is unavailable (no route, invalid connection, insufficient energy, or other actual guard) using existing rule/read-model output. Never duplicate route validation in the component.
5. Prevent star names, port labels, hop numbers, and LY labels from colliding at common zoom levels. Add label-priority/decluttering behavior that remains usable at small viewport sizes.
6. Ensure the selected destination and current location remain visually distinct, and the route remains identifiable when zooming or panning.
7. Keep the route summary and all actions visible using the UX-01 layout contract.

Acceptance criteria:
- Component tests cover empty route, one-hop route, multi-hop route, insufficient energy, safe route, unexplored lane, known pirate lane, and a route that is selected but not yet committed (if this is a real intermediate state).
- Tests assert that the labels for current node, destination, distance, and hop number do not overlap at supported mobile widths/zoom levels.
- A UI test verifies the actual action sequence: select node -> set/save course if required -> Begin Transit -> IN_TRANSIT.
- Verify the reducer still rejects invalid or unaffordable routes; the UI is explanatory, not authoritative.

Do not change the route graph, fog-of-war rules, pirate probabilities, energy costs, or the engine's first-hop departure semantics.
```

## UX-04 — Make the scan minigame genuinely phone-first

**Priority:** P1 — first-interaction ambiguity  
**User story:** As a phone player, I know exactly how to start and perform the scan, can see my progress, and can choose the optional assist without guessing what it costs or does.

**Screens to use:** `IMG_1115`, `IMG_1116`.

**What the screenshots expose**

- The instruction says `Tap Scan`, but the visible primary button says `Play`.
- The text includes Space/Enter keyboard instructions even though the screenshot is a touch-first phone screen.
- The play screen is sparse and does not visibly preview the count/progress target or explain the permitted tapping cadence in an immediately actionable way.
- `Flip a Quark (50+ in focus)` is not self-explanatory from the screenshot. Its real cost/effect must be checked before changing its wording.

**AI prompt**

```text
Implement UX-04 as one focused PR: remove ambiguity from the orbital scan minigame's mobile start and play experience.

Inspect the scan minigame binding, its simulation/input log, the existing start/result components, and the MINIGAME_SUBMIT / MINIGAME_ASSIST wiring. The reducer replays the submitted log and is the only judge; preserve that design.

Requirements:
1. Use one consistent verb for the primary action. If the run begins with a button, label it `Start scan` or another verb that matches the actual interaction. During play, the touch target should say `Scan` (not an unrelated `Play`).
2. Make the objective visible before and during play: required counted scans, time window, current counted scans, and the minimum pacing/cooldown rule. Use engine-provided values; do not duplicate the judge's thresholds in UI code.
3. Make the main interaction comfortable for touch, with a large target and clear active/disabled feedback. Keep keyboard input as a supported alternative, but do not make it the dominant instruction on a phone.
4. Explain the assist control using its actual game mechanic, eligibility, and consequence. Inspect what `50+ in focus` means; do not infer a currency, probability, or cost from the label alone.
5. Provide clear feedback when a tap is too early or is not counted, so the player can correct their rhythm instead of assuming the input failed silently.
6. Preserve deterministic input-log submission and replay. The UI may show a live preview, but the reducer remains authoritative.

Acceptance criteria:
- Tests cover start, counted tap, too-early tap, time-window expiry, successful completion, failed completion, and assist.
- The visible instructions and primary control use consistent language in both initial and active states.
- Touch targets meet the repository's accessibility sizing standard; VoiceOver announces progress and outcome changes.
- Add Storybook stories for initial, active, near-complete, success, failure, and assist-available states.

Do not alter scan difficulty, required scan count, cooldown timing, scoring, seeded behavior, or assist odds.
```

## UX-05 — Turn transit waiting into a useful, trustworthy check-in

**Priority:** P1 — idle-loop quality  
**User story:** As a player in transit, I understand how long remains, when I will arrive, what energy has been spent, and whether tapping to accelerate is optional and what it changes.

**Screen to use:** `IMG_1112`.

**What the screenshot exposes**

- The `Joule Details` card displays `???`, which looks like unfinished content.
- `Tap to go faster x1` does not explain what `x1` represents or what a tap changes.
- A countdown and an arrival clock time are shown together without clearly distinguishing travel time remaining from local wall-clock arrival time.

**AI prompt**

```text
Implement UX-05 as one focused PR: make the IN_TRANSIT screen informative during a wait while preserving the game's short-check-in and optional-acceleration design.

Inspect ActiveHop, totalSeconds/remainingSeconds, energy state, TIME_SKIP_CLICK, the transit tick handler, offline catch-up, and any existing destination-information read model.

Requirements:
1. Remove the literal `???`. Replace it with real, known destination/context information from an existing read model; if no useful information is available, omit the card rather than rendering a placeholder.
2. Label the countdown as travel time remaining. Label the arrival clock as an estimated local time and make clear that it is an estimate if the app can be backgrounded or suspended.
3. Explain the speed-up control in plain language. Derive the actual multiplier/behavior from the existing time-skip implementation; do not assume `x1` means one second, one tap, or a 1x rate.
4. Make it clear that acceleration is optional and that waiting still completes travel. Explain any actual resource/cost consequence if one exists; do not invent a cost.
5. Show route context that helps a short check-in: current leg, destination, progress, remaining route stops (if known), and relevant arrival information. Avoid filling space with decorative metrics that do not help a decision.
6. Use a real progress value derived from ActiveHop's authoritative values. Handle older saves where totalSeconds may be absent.

Acceptance criteria:
- Tests cover initial transit, mid-hop, nearly arrived, final leg, multi-leg route, missing totalSeconds, and time-skip progression.
- The UI countdown/progress agrees with reducer state after TICK and TIME_SKIP_CLICK.
- Offline/background catch-up cannot leave a stale ETA or stale destination card.
- No placeholder text is rendered when optional destination data is missing.

Do not add a component timer, use Date/Math.random for game progression, or change transit/energy/offline semantics.
```

## UX-06 — Make minigame outcomes explain what changed and what happens next

**Priority:** P1 — state-transition feedback  
**User story:** As a player finishing a scan or landing challenge, I understand the outcome, the game-state consequence, and the next valid action before I acknowledge the result.

**Screens to use:** `IMG_1116`, `IMG_1117`.

**What the screenshots expose**

- Both distinct minigames use a generic `You won` heading and an `OK` button.
- The scan result reports 100% resolution, while the landing result reports touchdown speed/drift, but neither screen strongly connects those metrics to the changed game state.
- The remaining screen area is mostly empty; that space could communicate the next consequence rather than more decorative UI.
- The reducer intentionally holds results until `MINIGAME_ACKNOWLEDGE_RESULT`; the visual design must respect that pending-result boundary.

**AI prompt**

```text
Implement UX-06 as one focused PR: make the shared minigame result experience contextual, actionable, and faithful to pending-result semantics.

Inspect the minigame registry/bindings, result/outcome read models, pendingResult handling, onWin/onLose effects, and MINIGAME_ACKNOWLEDGE_RESULT dispatch. Identify the actual consequences for scan success/failure and landing success/failure before writing copy.

Requirements:
1. Replace generic `You won` copy with a context-specific headline such as `Scan complete` or `Landing successful` when those descriptions match the actual outcome. Use an equally clear, non-shaming failure headline for loss.
2. Translate metrics into meaning. For scanning, explain whether the body is now fully scanned and what new information is available. For landing, explain whether the ship is now on the surface or has returned to orbit, based on the registered outcome effect.
3. Present the most useful performance detail without overwhelming the player: scan resolution/count/time or landing touchdown speed/drift, as appropriate.
4. Make the acknowledgement button state the next action/consequence (`Continue to orbit`, `Start mining`, or another exact action derived from the actual next state). Do not display a button label that promises a transition the reducer will not make.
5. Keep the result pending until the user acknowledges it. Do not fire onWin/onLose, update the phase, or grant a reward from component render or local state.
6. After acknowledgement, recompute the next-action recommendation from the resulting GameState so stale `NEXT Scan ...` copy cannot remain when the body has become scanned.
7. Keep a route back or retry/assist option only where the existing engine supports it.

Acceptance criteria:
- Test success, failure, abandon, and assist outcomes for scan and landing.
- Assert that no game-state consequence is applied before acknowledgement and each consequence is applied exactly once after acknowledgement.
- Assert that the post-ack screen and next-action recommendation match the actual destination phase and selected body.
- Add Storybook stories for each result type and outcome.

Do not change minigame judging, win/loss effects, seeded replay, or the once-only acknowledgement contract.
```

## UX-07 — Explain the mining cycle, yield, and acceleration

**Priority:** P1 — core idle-loop comprehension  
**User story:** As a player on a planet or moon, I understand what element is being mined, how long until the next extraction, how much I have collected, and what leaving or accelerating will do.

**Screen to use:** `IMG_1118`.

**What the screenshot exposes**

- The screen shows a cycle timer, `0 units held`, `0 EN/m (Mining)`, and an element badge (`New`, `rare`, `5m`) without explaining how those values relate.
- The action rail offers `Take Off / Leave Surface` and `Tap to accelerate x1`, but the trade-off between waiting, accelerating, and leaving is not made explicit.
- The selected element is visible, but the screen could better reinforce whether extraction is currently active and when cargo will change.

**AI prompt**

```text
Implement UX-07 as one focused PR: make LANDED_MINING readable as an idle extraction loop, not a collection of unexplained numbers.

Inspect mining.ts, mining state/read models, SELECT_MINING_ELEMENT, ADVANCE_MINING, TICK/TIME_SKIP_CLICK, cargo updates, discovery handling, and the current mining screen components. Trace the meaning and units of every displayed mining metric before changing its label.

Requirements:
1. Make the current activity explicit: show the body name and the selected element as `Mining Cadmium` (or the actual selected element), or show a clear choose-element state if no element is selected.
2. Explain the cycle timer as time until the next extraction event. Pair it with a progress indicator that has an accessible text equivalent.
3. Clarify `units held` with a plain-language label such as `In cargo` if that matches the actual cargo state. Show the newly acquired amount after a cycle/discovery when the engine exposes it.
4. Inspect `0 EN/m (Mining)` and `New / rare / 5m`; display precise units and definitions. Do not guess whether these values are per-minute energy, a rarity/timing tier, or an estimate.
5. Explain whether accelerating changes only game time or consumes any resource. Derive the behavior from TIME_SKIP_CLICK; do not imply a cost that does not exist.
6. Explain that taking off ends the current surface activity and show any real consequence before the player confirms if the action is irreversible or loses a probe.
7. Keep the core interaction optimized for short check-ins: the player should be able to glance at the current element, next extraction, and cargo amount without reading a paragraph.

Acceptance criteria:
- Test no element selected, element selected, cycle in progress, cycle completion, cargo increment, new discovery, accelerated time, and takeoff.
- Displayed timer and cargo values must be derived from authoritative state, not a local interval or locally calculated yield.
- Add Storybook stories for each state and verify the important information remains visible at 390x844 and 320x568.

Do not change extraction cadence, rarity, yield, cargo rules, or energy mechanics.
```

## UX-08 — Connect the discovery reward to a meaningful follow-up decision

**Priority:** P2 — reward-to-progression continuity  
**User story:** When I discover an element, I can celebrate the discovery, understand my Codex progress, and choose between continuing to mine here or following the next useful lead.

**Screen to use:** `IMG_1119`.

**What the screenshot exposes**

- The atomic-number card and `Codex 4 / 118` make the discovery feel important.
- `Keep mining` is the dominant action, while the next hint points to `Zn at Sol · 14 EN`; the screen does not explain why staying at the current body is preferable to following the next hint, or vice versa.
- The screen omits some potentially useful context, such as the discovery source and any quantity actually received, if those values are available.

**AI prompt**

```text
Implement UX-08 as one focused PR: strengthen the discovery moment and make its follow-up actions reflect the real Codex/mining state.

Inspect DiscoveryRecord, lastDiscovery, cargo, discoveredElementIds, ACK_DISCOVERY, the next-element hint/read model, and the existing Codex navigation. Determine exactly what the discovery acknowledgement changes and which quantities are actually available before adding details.

Requirements:
1. Preserve the strong discovery reveal and element identity (symbol, name, atomic number, rarity/period/group where already available).
2. Make Codex progress understandable: retain `4 / 118`, but add an accessible label such as `Elements discovered` so the fraction has context.
3. Show the discovery source (mining or market) and quantity only if those values are authoritatively available. Do not invent a mining quantity from the discovery record.
4. Present the next hint as a lead, including target system/body and energy requirement only when the read model can provide them accurately.
5. Differentiate `Keep mining here` from `Follow next lead`. If the current body has more useful targets, explain that. If the next lead is elsewhere, make the destination and travel prerequisite clear.
6. Preserve the exact discovery acknowledgement flow. Viewing the Codex and continuing mining must not accidentally acknowledge twice or lose the discovery context.
7. Ensure the next action after dismissing the discovery is consistent with the updated state and not stale.

Acceptance criteria:
- Tests cover a mining discovery, a market discovery, missing optional quantity, next hint in the current system, next hint in another system, and no available hint.
- The primary action is based on actual available progression data, not hard-coded assumptions about the current body.
- Add Storybook stories for first discovery and repeat/known-element acquisition where those states exist.

Do not alter discovery award rules, Codex victory conditions, or the seeded universe.
```

## UX-09 — Clarify the global HUD, bottom navigation, and status badges

**Priority:** P2 — cross-screen comprehension and accessibility  
**User story:** As a new or returning player, I can interpret my core resources and navigate to the major game areas without needing to remember unexplained abbreviations or icon meanings.

**Screens to use:** all supplied screenshots, especially `IMG_1107`, `IMG_1111`, `IMG_1112`, `IMG_1118`, `IMG_1119`.

**What the screenshots expose**

- The HUD uses compact values such as `100 CR`, `100/100`, and `3/118` with limited visible labels.
- The bottom navigation label `Hold` may be less direct than `Cargo` for players who do not know the game's terminology.
- Port badges such as `115 for Codex`, `7 new`, and the Comms badge `4` need clear context and accessible names.

**AI prompt**

```text
Implement UX-09 as one focused PR: improve the semantics and accessibility of the shared mobile HUD and navigation without materially increasing its height.

Inspect the shared HUD, bottom navigation, badges, resource models, cargo/hold screen, missions, and comms unread-count source. Preserve the current information architecture unless testing reveals a concrete ambiguity.

Requirements:
1. Make credits, energy, and Codex progress understandable through visible labels, accessible names, or a concise first-use explanation. Keep the compact visual treatment where it is already clear.
2. Inspect whether `Hold` means cargo hold. If so, test whether `Cargo` is clearer and update the label consistently without breaking routes, analytics, or tests. Do not rename it merely for stylistic preference.
3. Give badges their units/context: distinguish counts, prices, unread messages, and available Codex discoveries. For example, `4` should be announced as `4 unread messages` if that is its actual meaning.
4. Ensure every icon-only control has an accessible name and each bottom-nav item exposes selected state to VoiceOver.
5. Verify touch targets, contrast, focus indication, dynamic text sizing, and screen-reader announcement of important state changes (arrival, new discovery, expired contract, minigame result).
6. Keep the persistent HUD visually subordinate to the current phase's primary action.

Acceptance criteria:
- Add axe-core/accessibility tests for the shared shell and all affected stories.
- Add tests for badge labels and selected navigation semantics.
- Verify at 320px width and with larger text settings that labels do not collide or clip.
- Confirm the resource values still come from GameState/read models and are not duplicated in local component state.

Do not alter resource values, badge business rules, navigation destinations, or the reducer.
```

## UX-10 — Lock the full scan-to-mine-to-warp journey with automated UX contracts

**Priority:** P2 — regression prevention / release confidence  
**User story:** As the maintainer, I can change the interface without silently breaking the player's understanding of the state-machine journey, mobile geometry, or the relationship between a recommendation and its available action.

**Screens to use:** the full `IMG_1107`–`IMG_1119` set.

**AI prompt**

```text
Implement UX-10 as one focused PR: add an automated mobile UX contract for the visible early-game journey, using the existing testing pyramid and the engine's real reducer actions.

First inspect current Vitest, React Testing Library, Storybook, Playwright/WebKit, and geometry-contract infrastructure. Reuse existing helpers and avoid turning every component assertion into a slow browser test.

Build a deterministic test journey that covers the actual supported path:
1. Complete install into the appropriate new-run state.
2. Enter/undock to the system hub where required.
3. Select a body and start its scan.
4. Submit a deterministic successful scan log and acknowledge the pending result.
5. Approach landing only when the body is scanned; submit a deterministic landing result and acknowledge it.
6. Enter LANDED_MINING, select an available element, advance authoritative time, and verify cargo/discovery updates.
7. Acknowledge the discovery and verify the next action is current.
8. Take off to orbit/hub and plan a valid route.
9. Engage warp from a valid hub/spaceport state, progress transit, and verify arrival into the actual destination phase.
10. Include a return-from-background/offline catch-up case where practical, verifying that arrival/mining/probe/contract outcomes remain engine-owned.

Requirements:
- Put reducer/transition correctness in fast engine tests; put component state/labels in React Testing Library tests; put only critical cross-screen transitions in Playwright/WebKit.
- Add geometry contracts for the screens in this review: system hub, map route sheet, spaceport welcome, transit, scan prompt/result, landing result, mining, and discovery.
- Assert primary-action visibility, route summary visibility, no fixed-chrome overlap, no accidental app-shell page scroll, and no clipped text at the supported mobile viewport sizes.
- Assert that every visible primary action is valid for the current phase and that a state transition updates the recommended next action.
- Include at least one failure/assist path so the UI does not only work on an all-success run.
- Keep test seeds and minigame logs deterministic. Never use arbitrary waits to simulate game time when a reducer tick or time-skip action can be dispatched directly.
- Produce a short test report in the PR: scenarios, viewport sizes, assertions, and any intentionally untested path.

Acceptance criteria:
- The journey passes in the project's supported browser setup, including WebKit at the phone reference viewport.
- Geometry assertions fail when a fixed action row covers the route summary or another primary control.
- A recommendation/primary-action mismatch fails a component-level test.
- No engine behavior changes are required to make the tests pass. If an engine defect is exposed, report it separately rather than silently changing game rules in this UX PR.

Do not replace the existing test pyramid with a giant screenshot-only E2E suite. Use geometry and state/semantic assertions as the primary regression signal; keep visual snapshots supplemental.
```

---

## 4. Suggested PR order and exit criteria

| Order | Prompt                         | Why it comes here                                                                   |
| ----: | ------------------------------ | ----------------------------------------------------------------------------------- |
|     1 | UX-01 — Viewport and occlusion | Shared layout defects can invalidate every other screen improvement                 |
|     2 | UX-02 — Next-action hierarchy  | Fixes the core question, “What should I do now?” across phases                      |
|     3 | UX-03 — Route planner clarity  | Travel is a costly, multi-step decision and deserves explicit semantics             |
|     4 | UX-04 — Scan interaction       | Resolves a direct instruction/control mismatch in the core exploration loop         |
|     5 | UX-05 — Transit wait           | Improves the short check-in experience and removes placeholder content              |
|     6 | UX-06 — Minigame results       | Connects successful/failed play to actual state-machine consequences                |
|     7 | UX-07 — Mining clarity         | Makes the central idle extraction loop understandable                               |
|     8 | UX-08 — Discovery follow-up    | Converts the reward into a clear next decision                                      |
|     9 | UX-09 — HUD and navigation     | Polishes global terminology and accessibility after layout/action hierarchy settles |
|    10 | UX-10 — Journey contracts      | Locks the complete experience against regressions after the preceding changes       |

**Definition of done for the sequence**

- A new player can identify the recommended next action without interpreting multiple competing CTAs.
- A player can plan and begin a warp while understanding first-hop energy cost, route state, and lane warnings.
- A player can scan, land, and mine using touch-first interactions with clear progress and result feedback.
- A player can leave and return without losing trust in timers, progress, or the displayed next action.
- Every key screen fits the phone viewport and fixed chrome never hides a decision-critical element.
- UI tests verify presentation and action availability; reducer tests remain the authority for game mechanics.

---

## 5. Source references

These links are supplied for the implementation agent to verify current behavior before changing copy or wiring. The branch may evolve; inspect the checked-out worktree rather than treating this review as a substitute for source inspection.

- [Repository README — game loop, short-session intent, mobile shell, and architecture](https://github.com/JeffBuda/space-exploration-pwa/blob/main/README.md)
- [GamePhase, GameState, and GameAction types](https://github.com/JeffBuda/space-exploration-pwa/blob/main/src/engine/gameStateMachine.types.ts)
- [Core phase transitions, route engagement, and tick handling](https://github.com/JeffBuda/space-exploration-pwa/blob/main/src/engine/gameStateMachine.transitions.ts)
- [Minigame start, scan/landing triggers, pending results, and acknowledgement](https://github.com/JeffBuda/space-exploration-pwa/blob/main/src/engine/gameStateMachine.minigames.ts)
- [Warp eligibility by phase](https://github.com/JeffBuda/space-exploration-pwa/blob/main/src/engine/actionRules.ts)

**Phase-count note:** At the time of this review, the public `GamePhase` union contains 11 literal phase names, although the supplied reducer header describes 12 canonical phases. Resolve that documentation/type discrepancy deliberately; it is not a reason to add a UI phase.
