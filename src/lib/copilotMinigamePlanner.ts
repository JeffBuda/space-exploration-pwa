/**
 * The d100 assist and the abort for the minigame on screen ("roll", "abort", …).
 *
 * The engine's `MINIGAME_ASSIST` action is the always-available alternative to
 * playing a minigame: it judges the run by its deterministic, attempt-seeded
 * roll. "roll" then claims that result in the same step, so the player's one
 * word settles it. This planner names what the roll resolves (the orbital scan,
 * the probe landing, or evading a pirate ambush) and reports the outcome the
 * reducer actually produced, previewed through `actionPlan`; the roll itself is
 * never altered. A result already held on screen is claimed only by the
 * player's own "acknowledge result".
 */
import { lookup } from '@/lib/records';
import { traitsOf } from '@/engine/phaseTraits';
import {
  AMBUSH_MINIGAME,
  LANDING_MINIGAME,
  SCAN_MINIGAME,
} from '@/engine/minigames/minigame.types';
import type { GameState } from '@/engine/gameStateMachine.types';
import { actionPlan, blockedPlan, phaseLabel } from './copilotPlanSupport';
import type { CopilotPlan, CopilotReply, FlightCommand } from './copilotTypes';

/** The body a landing run is about, named for the summary and the reply. */
function landingBodyName(state: GameState): string | null {
  const subject = state.minigames.active?.subject;
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const body = bodies.find((candidate) => candidate.id === (subject ?? state.selectedBodyId));
  return body?.name ?? null;
}

function isLanding(state: GameState): boolean {
  return state.minigames.active?.kind === LANDING_MINIGAME || traitsOf(state).onBody;
}

function isAmbush(state: GameState): boolean {
  return state.minigames.active?.kind === AMBUSH_MINIGAME || traitsOf(state).inTransitFamily;
}

function isScan(state: GameState): boolean {
  return state.minigames.active?.kind === SCAN_MINIGAME;
}

/** What the pending roll resolves, in the words the player confirms. */
function assistSummary(state: GameState): string {
  if (isScan(state)) {
    const name = landingBodyName(state);
    return `Roll the d100 to resolve the orbital scan${name === null ? '' : ` of ${name}`}`;
  }
  if (isLanding(state)) {
    const name = landingBodyName(state);
    return `Roll the d100 to resolve the probe landing${name === null ? '' : ` on ${name}`}`;
  }
  if (isAmbush(state)) return 'Roll the d100 to try to evade the pirate ambush';
  return 'Roll the d100 to resolve this minigame';
}

const HELD_SUFFIX =
  ' The result is held until you acknowledge it — Try saying: "acknowledge result".';

/**
 * The outcome of a roll that has already been claimed, with the retry guidance for a loss.
 * `settled` is the state after the roll and its claim, so the words describe what happened.
 */
function assistReply(state: GameState, settled: GameState): CopilotReply {
  const assist = settled.minigames.lastAssist;
  const lead =
    assist === null ? 'Rolled the d100. ' : `Rolled ${assist.roll} (needed ${assist.threshold}+). `;
  if (settled.gamePhase === 'LANDED_MINING') {
    const name = landingBodyName(state);
    return {
      text: `${lead}The probe landed${name === null ? '' : ` on ${name}`}. You are on the surface.`,
    };
  }
  if (settled.gamePhase === 'ORBITING_BODY' && isScan(state)) {
    const name = landingBodyName(state);
    const scanned =
      name !== null &&
      state.minigames.active?.subject !== undefined &&
      settled.scannedBodyIds.includes(state.minigames.active.subject);
    return scanned
      ? {
          text: `${lead}The planet came into focus — ${name} is scanned and its minable elements are revealed.`,
        }
      : {
          text: `${lead}The scan did not come into focus and you are back in orbit. Say "scan" again to try another pass.`,
        };
  }
  if (settled.gamePhase === 'ORBITING_BODY') {
    return {
      text: `${lead}The probe was lost and you are back in orbit. Say "land" again to try another landing.`,
    };
  }
  if (settled.gamePhase === 'IN_TRANSIT') {
    return {
      text: `${lead}Ambush evaded — the pirates let you go and your transit has resumed.`,
    };
  }
  if (settled.gamePhase === 'PIRATE_LOSS') {
    return {
      text: `${lead}The pirates breached the hold. Say "continue" to accept the toll and resume your transit.`,
    };
  }
  return { text: `${lead}The d100 resolved the minigame.` };
}

/** Plan calling off the run on screen: any run can be given up, and the loss is held like any finish. */
export function planMinigameAbort(state: GameState): CopilotPlan {
  if (state.minigames.pendingResult) {
    return blockedPlan(
      'Abort',
      `The minigame already finished and its result is held.${HELD_SUFFIX}`
    );
  }
  if (state.gamePhase !== 'MINIGAME' || state.minigames.active === null) {
    return blockedPlan(
      'Abort',
      `Nothing to abort. Abort works while a minigame is on screen. You are on the ${phaseLabel(state)} screen.`
    );
  }
  if (state.minigames.active.kind === SCAN_MINIGAME) {
    return actionPlan(
      state,
      'Abort the orbital scan and return to orbit',
      [{ type: 'MINIGAME_ABORT' }],
      () => ({
        text: `Scan aborted. The body is still unscanned — say "scan" to try again.${HELD_SUFFIX}`,
      })
    );
  }
  if (traitsOf(state).onBody) {
    return actionPlan(
      state,
      'Abort the landing and return to orbit',
      [{ type: 'ABORT_LANDING' }],
      () => ({ text: `Landing aborted. Back in orbit.${HELD_SUFFIX}` })
    );
  }
  return actionPlan(
    state,
    'Give up this run and take the loss',
    [{ type: 'MINIGAME_ABORT' }],
    () => ({
      text: `Run given up — the loss is held like any finish.${HELD_SUFFIX}`,
    })
  );
}

/** Plan taking the d100 assist for the minigame currently on screen. */
export function planMinigameAssist(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'MINIGAME' || state.minigames.active === null) {
    return blockedPlan('Roll the d100', 'No minigame is on screen right now.');
  }
  if (state.minigames.pendingResult) {
    return blockedPlan(
      'Roll the d100',
      `The minigame already finished and its result is held.${HELD_SUFFIX}`
    );
  }
  return actionPlan(
    state,
    assistSummary(state),
    [{ type: 'MINIGAME_ASSIST' }, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' }],
    (settled) => assistReply(state, settled)
  );
}

/** Plan the player's own acknowledgement of the held minigame result: their OK press, in words. */
export function planMinigameAcknowledge(state: GameState): CopilotPlan {
  if (!state.minigames.pendingResult) {
    return blockedPlan(
      'Acknowledge the result',
      'No minigame result is waiting to be acknowledged.'
    );
  }
  return actionPlan(
    state,
    'Acknowledge the held minigame result',
    [{ type: 'MINIGAME_ACKNOWLEDGE_RESULT' }],
    (next) => ({
      text: `Result acknowledged — ${
        next.minigames.lastResult?.won === true
          ? 'the run is settled in your favour'
          : 'the run is settled against you'
      }. You are on the ${phaseLabel(next)} screen.`,
    })
  );
}

type MinigameFlightCommand = Extract<
  FlightCommand,
  { readonly kind: 'abort' | 'roll' | 'acknowledge_result' }
>;

export function isMinigameFlightCommand(command: FlightCommand): command is MinigameFlightCommand {
  return (
    command.kind === 'abort' || command.kind === 'roll' || command.kind === 'acknowledge_result'
  );
}

/** Routes the minigame flight commands (abort, the d100 roll, acknowledgement) to their planners. */
export function planMinigameFlightCommand(
  command: MinigameFlightCommand,
  state: GameState
): CopilotPlan {
  switch (command.kind) {
    case 'abort':
      return planMinigameAbort(state);
    case 'roll':
      return planMinigameAssist(state);
    case 'acknowledge_result':
      return planMinigameAcknowledge(state);
  }
}
