# PR 13 Handoff — StarBot Cannot Yet Win a Game Through Chat Alone

**For:** the next agent picking up PR 13 ("Prove the game can be won through chat alone
across 10 seeds") from `docs/starbot/starbot-second-phase-implementation-plan.md`.
**Verdict:** the test is built and honest, and today **all ten seeds lose in four turns**
at the install gate. StarBot is a good command parser for the happy path (select → warp →
scan → orbit → mine → trade all parse and confirm correctly), but it is missing every
command that advances time, starts/finishes phases, or plays a minigame — so a chat-only
run cannot leave `INSTALL_GATE`, let alone complete the Codex. This doc inventories each
gap with evidence and the smallest fix for it. Do not weaken the test to make it pass;
close the gaps (expected four small PRs, §5).

Scope note: **contracts are out of scope for this gate** (no chat contract commands exist,
and the winning strategy below must not use them). The autopilot's contract use in
`src/engine/endgameSimulation.test.ts` is a soak test of the contract mechanics, not a
requirement for winning: the win condition is discovering all 118 elements
(`CODEX_VICTORY`). The advisor's contract objective is inert in a run that never accepts
a contract.

---

## 1. The harness (already built — do not weaken it)

`src/lib/copilotChatOnlyWin.test.ts` is the PR 13 test.

- **Seeds:** the ten documented endgame-basket seeds (`sol-prime-001`, `53`, `136`,
  `259`, `272`, `2`, `89`, `361`, `301`, `187`).
- **Strategy agent** (`decideUtterance`): receives only `ChatViewMessage[]`
  (`role`/`text`/`card`) — the chat pane a player sees. It has no `GameState`, no
  dispatch, no planner/solver access, and its entire strategy is: answer `yes` to a
  proposal (`Proceed?`), say any phrase StarBot suggested (`Try saying: "…"`), otherwise
  ask `What should I do next?`. The solver is reachable only through the public
  chat-facing advice path (`COPILOT_ADVISOR` via `submitCopilotInput`), per PR 10.
- **Host**: owns the state, applies each confirmed step's actions through `gameReducer`
  (exactly what `useCopilotSession` dispatches in the app), and is the only side allowed
  to assert the terminal `CODEX_VICTORY` phase. **The host deliberately never injects
  `TICK`** — time may only advance through chat commands (gap G2). Injecting ticks, or
  dispatching solver actions between turns, would cheat the gate.
- **Budgets:** 20,000 chat turns per seed (≈2× the endgame bot's 10,000-action cap, for
  command+confirm pairs plus advice asks) and a loop stop when StarBot repeats the same
  reply three turns running.
- **Failure reporting:** `formatChatLoss` prints seed, category, final phase, turn count,
  StarBot's last words and the full transcript. Categories: `MISSING_COMMAND`,
  `MISSING_INFO`, `INVALID_ACTION`, `ADVISOR_LIMITATION`, `LOOP`, `BUDGET_EXHAUSTED`.
- **Status:** the winning test is `it.fails(...)` — expected to fail today, and it will
  turn red the day the gaps are fixed. **Finishing PR 13 means removing `.fails`** (and
  updating the "EXPECTED TO FAIL" header) once all ten seeds win. The three supporting
  tests (strategy purity, classifier, determinism/budget) already pass.

Current result for every seed (verified 2026-12-11):

```
CHAT-ONLY LOSS seed=53 category=MISSING_COMMAND phase=INSTALL_GATE turns=4
last StarBot response: I can't see a clear next step from here. You are on the Install
Gate screen. Finish the install to start your run. …
```

## 2. How the gaps were found

1. The harness above (stops at G1 — everything below G1 was therefore probed directly).
2. A solver-action audit: every action the headless autopilot can emit
   (`PHASE_DECIDERS` in `src/playkit/autopilot/solver.ts:264`) mapped against what the
   chat planners (`src/lib/copilotFlightPlanner.ts`, `copilotRoutePlanner.ts`,
   `copilotInfoPlanner.ts`) can emit. Chat today covers `PLOT_ROUTE_NODE`, `ENGAGE_WARP`,
   `SCAN_CURRENT_SYSTEM`, `SELECT_BODY`, `APPROACH_LANDING`, `SELECT_MINING_ELEMENT`,
   `TAKE_OFF`, `ENTER_SPACEPORT`, `ENTER_MARKET`/`LEAVE_MARKET`, `EXECUTE_TRADE`,
   probes and read-only reports. Everything else the solver does is missing from chat.
3. Live utterance probes against fixture states (hub, transit, orbit, descent, landed,
   docked, pirate-loss, both minigames) — quoted verbatim in §3.

## 3. Gap inventory

Severity: **blocker** = a chat-only run cannot finish while it exists. **Info** = the
advice path may route around it, but PR 13's inspection promise fails.

### G1 — Cannot start a run (blocker)

- Solver: `COMPLETE_INSTALL` at `INSTALL_GATE` (`solver.ts:265`).
- Chat: `start`, `begin`, `finish the install`, `new game` → _"Sorry, I didn't catch a
  command."_ Advice at the gate has nothing to suggest (`EXPLORE_FREELY` → `null` in
  `src/playkit/autopilot/objective.ts`; fallback text in
  `copilotOnboardingPlanner.ts:73` points at the on-screen install button).
- Fix: a `start`/`finish install` flight command → `COMPLETE_INSTALL`
  (`{ isStandalone: true, existingRun: false }` for a fresh headless run; mirror the
  app's install screen semantics). One planner case + parser verbs + one
  `screenNextStepText` utterance. **Acceptance:** harness leaves `INSTALL_GATE` on
  `yes`-confirmation of the start proposal.

### G2 — Nothing advances time (blocker, the big one)

In the app, the wall-clock tick (`useCentralizedTick`) advances transit, scans, descents,
mining and energy regen, and the UI cadence button
(`TIME_SKIP_CLICK`) accelerates them. Chat exposes neither: its only time command is a
**one-second** `TIME_SKIP_CLICK` (tier 0) for orbital scan and descent
(`copilotFlightPlanner.ts:28`, `109`, `148`). The deterministic harness has no wall clock,
so time must be commanded in chat.

| Timer                                   | Chat today                                                                                                                                               | Evidence                                   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Warp transit (`IN_TRANSIT`, ~3 min/hop) | No command at all. `wait` → _"Sorry, I didn't catch a command."_ Advice `ARRIVING` has no suggested utterance (`adviceCopy.ts:145`).                     | Probe, transit fixture                     |
| Mining cycle (`LANDED_MINING`)          | `mine Fe` only _selects_ the element. Repeating it re-selects; cargo never fills, nothing is ever discovered. `scan` is blocked on the surface.          | Probe: cargo `{}` after select + re-select |
| Energy regen (hub/port)                 | No wait. `WAIT_FOR_ENERGY` advice draft has no utterance (`adviceCopy.ts:106`); the player can only re-ask.                                              | Advisor code; solver `waitForEnergy`       |
| Orbital scan (30 s) / descent (~20 s)   | One tap = 1 s per command+confirm pair → 30–50 turns per body, ×~100 bodies. Death by a thousand turns; also blows the turn budget once G2a–c are fixed. | Probe: 29 s, 28 s remaining                |

- Fix: a `wait` command family in the flight planner — `wait`, `wait for energy`,
  `accelerate`, optionally `wait <seconds>|<minutes>` — that plans a bounded `TICK`
  (delta = the remaining time the planner can read from state: hop remaining, cycle
  remaining, scan/descent remaining, or energy shortfall × `SECONDS_PER_ENERGY`), always
  through the normal preview/confirm path. Alternatively emit `TIME_SKIP_CLICK` at the
  tier that covers the remainder. Give `ARRIVING` and `WAIT_FOR_ENERGY` advice drafts the
  utterance `wait` (checked runnable by `copilotAdviceStep` automatically). Keep the
  human wording honest: confirm-first, state the duration in the summary.
- **Acceptance:** from `IN_TRANSIT`, `wait`+`yes` arrives; landed, `mine Fe` → `wait`
  completes a cycle and the Codex count rises; hub at 0 EN, `wait` refills enough to scan.

### G3 — Minigames cannot be played or assisted from chat (blocker)

Every landing descent ends in the lander minigame (`MINING_PROBE_LANDER`) and pirated
lanes ambush into the signal-jammer game (`LANE_AMBUSH`) mid-transit. Chat has **no**
minigame command:

- `what should i do next` in the lander → _"Land on Earth."_ (the `MINE` draft's
  utterance `land`, silently dropped by `adviceStep`'s runnable check because `land` is
  blocked in `MINIGAME` — misleading guidance while a game is on screen).
- `roll` → _"Sorry, I didn't catch a command."_ — despite onboarding text promising it:
  _"Play it, or say "roll" to take the d100 instead"_ (`copilotOnboardingPlanner.ts:86`)
  and the `EVADE_PIRATES` draft (`adviceCopy.ts:155`) naming the jammer UI / d100.
- `abort` in a minigame → _"Nothing to abort. Abort works during a landing descent."_

The engine's sanctioned chat-friendly path already exists: `MINIGAME_ASSIST` settles the
run by its deterministic d100 (`gameStateMachine.minigames.ts:200`, threshold 50 for both
games). A lost assist roll burns the attempt and the player retries the descent/leg —
attempt keys change per entry, so retries are deterministic but eventually succeed.
Playing the canvas minigames from chat text is out of scope (timing input), and playing
them via solver oracle logs would violate PR 13's anti-cheating rules.

- Fix: `roll` / `take the d100 assist` flight command → `MINIGAME_ASSIST` (confirm
  policy: treat like other mutations); wire `EVADE_PIRATES` and the lander-on-screen
  objective to suggest `roll`; stop `MINE`/`SCAN_BODY` drafts from suggesting
  `land`/`scan` while `gamePhase === 'MINIGAME'`. Note the assist is ~50% per attempt —
  the harness loop/turn budgets must absorb retries across ~118 landings + ambushes;
  if that proves too slow, that is a budget conversation, not a rules change.
- **Acceptance:** probe both minigame fixtures: `roll`+`yes` settles (landed or back in
  orbit with the loss reported; transit resumed or `PIRATE_LOSS`).

### G4 — Pirate-loss acknowledgement unreachable (blocker when a toll lands)

After a failed evasion the engine sits in `PIRATE_LOSS` awaiting
`ACKNOWLEDGE_PIRATE_LOSS`. Chat: `continue` → _"Sorry, I didn't catch a command."_;
onboarding says _"Use the on-screen buttons to continue"_
(`copilotOnboardingPlanner.ts:87`). Advice replies as if still arriving.

- Fix: `continue` → ack action (`destinationHasSpaceport` derived from state, as the
  solver does in `solver.ts:226`). **Acceptance:** from `PIRATE_LOSS`, `continue`+`yes`
  resumes transit/arrives.

### G5 — Cannot undock (blocker for bodies in port systems)

At `SPACEPORT_WELCOME`, `orbit Earth` → _"Pick an orbit target from the star system
screen"_ and `undock` → not caught. `UNDOCK_TO_ORBIT` has no chat command, so bodies in
any system with a spaceport are unreachable from chat (warp away and the next arrival
docks again). The advisor's `SCAN_BODY` utterance `orbit <body>` is silently dropped in
this phase by the runnable check — advice becomes a dead end with no explanation.

- Fix: `undock` → `UNDOCK_TO_ORBIT`; and/or allow `orbit <body>` from
  `SPACEPORT_WELCOME` to plan undock+select together. **Acceptance:** docked at Sol,
  `orbit Earth` (or `undock` then `orbit Earth`) reaches `ORBITING_BODY`.

### G6 — Cannot leave orbit (blocker)

`BACK_TO_SYSTEM` has no command: `back` / `back to system` → not caught; `leave orbit`
is misread as an orbit-body request (_"Which body? Bodies here: Earth, Luna."_). After
scanning/mining an exhausted or unsafe body the chat player is stranded in orbit
(except landing on it). The solver returns freely (`solver.ts:173`).

- Fix: `back` / `back to system` / `leave orbit` → `BACK_TO_SYSTEM` from
  `ORBITING_BODY`. **Acceptance:** probe utterance reaches `STAR_SYSTEM_HUB`.

### G7 — Local inspection surface is missing (info)

PR 13 lets the agent "inspect systems, stars, planets, bases, resources, and probes
through chat." Today:

- `what is at this system`, `what planets are here`, `what can i mine here` → _"That's a
  question, not a command…"_ (the pre-PR-1 rejection in `copilotSession.ts:116` still
  fires for questions the read-only layer doesn't claim). The one-working exception is
  `how do i mine` while landed, which lists minables (`copilotOnboardingPlanner.ts:106`).
- `tell me about Earth` → _""earth" isn't on my known charts"_ — system telemetry only;
  no body inspection, and **no chat reply anywhere lists the bodies in the current
  system** (the hub UI shows them; chat sees only a body count in the system card,
  `copilotRoutePlanner.ts:155`). A chat-only player who didn't follow advice literally
  could not name a body to orbit.
- `codex` reports a count only; which elements are missing is UI-only (the advisor's
  travel/mine hints name specific undiscovered elements, which largely covers steering).

With G1–G6 fixed the advice loop alone is probably sufficient to win, so treat G7 as
_should-fix for PR 13's letter, not its spirit_: add read-only `what's here` /
`what can I mine here` (fog-filtered: discovered systems; scanned-body minables where
the surface rules require a scan) and a body-info command, per the PR 5 plan
(`system/star:moon` locators). At minimum, replace the stale question rejection with a
pointer to the nearest working question (`where am i`, `how do i mine`, `status`).

### G8 — Assumption to verify once G1–G6 land: the credit economy

Nothing in the win path _requires_ credits (scans and warp cost energy; mining is free;
probes are optional), so the chat player likely never needs the market. If a seed proves
otherwise, `buy`/`sell` already exist (one confirm per trade). Do not route the harness
player through trading/advice loops until a seed actually demands it — and if it does,
that is an advisor limitation to report, not a reason to touch the harness rules.

## 4. Suggested fix order

1. **PR A — phase plumbing:** G1 start, G6 back, G5 undock, G4 pirate-loss continue.
   Small, independent planner cases in `copilotFlightPlanner.ts` + parser verbs
   (`copilotIntentCatalog.ts`, `shipCopilotParser`) + onboarding next-step utterances.
   Each with a probe test in `shipCopilotParser.test.ts` style.
2. **PR B — time:** G2 `wait`/`accelerate` planner (bounded `TICK` from state) +
   `ARRIVING`/`WAIT_FOR_ENERGY` utterances in `adviceCopy.ts`. This is the delicate one:
   preview must use the same reducer path (`actionPlan`) so a blocked wait (e.g. capped
   delta) is refused honestly.
3. **PR C — minigames:** G3 `roll` → `MINIGAME_ASSIST`, fix minigame-phase advice, fix the
   onboarding line that already promises `roll`. Coordinated with the PR 14 (Arc Welder)
   scope conversation — the d100 assist is the established alternative for every game.
4. **PR D — information:** G7 read-only local inspection; replace stale question rejection.
5. **Close PR 13:** run `src/lib/copilotChatOnlyWin.test.ts`, remove `.fails` and the
   expected-fail header, keep the transcripts-on-failure reporting. If any seed still
   loses, the failure report (seed, transcript, last StarBot line, category) is the bug
   report — categorise it into §3's taxonomy rather than tuning the player.

## 5. Acceptance re-run

```bash
npx vitest run src/lib/copilotChatOnlyWin.test.ts   # after fixes: remove .fails first
npm run verify                                      # repo gate
```

A passing run means: ten fresh seeds, every action a confirmed chat step, every decision
traceable to a StarBot text reply, ending in `CODEX_VICTORY` — with turn counts and
transcripts retained in the test output for audit. Anything less is a gap in §3, not a
test bug.
