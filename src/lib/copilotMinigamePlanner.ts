/**
 * The d100 assist and the abort for the minigame on screen ("roll", "abort", …).
 *
 * The engine's `MINIGAME_ASSIST` action is the always-available alternative to
 * playing a minigame: it settles the run by its deterministic, attempt-seeded
 * roll. This planner only names what that roll resolves (the orbital scan, the
 * probe landing, or evading a pirate ambush) and reports the outcome the reducer
 * actually produced, previewed through `actionPlan`; the roll itself is never altered.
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
import type { CopilotPlan, CopilotReply } from './copilotTypes';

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

/** The outcome the previewed reducer run produced, with the retry guidance for a loss. */
function assistReply(state: GameState, next: GameState): CopilotReply {
  const assist = next.minigames.lastAssist;
  const lead =
    assist === null ? 'Rolled the d100. ' : `Rolled ${assist.roll} (needed ${assist.threshold}+). `;
  if (next.gamePhase === 'LANDED_MINING') {
    const name = landingBodyName(state);
    return {
      text: `${lead}The probe landed${name === null ? '' : ` on ${name}`}. You are on the surface.`,
    };
  }
  if (next.gamePhase === 'ORBITING_BODY' && isScan(state)) {
    const name = landingBodyName(state);
    const scanned =
      name !== null &&
      state.minigames.active?.subject !== undefined &&
      next.scannedBodyIds.includes(state.minigames.active.subject);
    return scanned
      ? {
          text: `${lead}The planet came into focus — ${name} is scanned and its minable elements are revealed.`,
        }
      : {
          text: `${lead}The scan did not come into focus and you are back in orbit. Say "scan" again to try another pass.`,
        };
  }
  if (next.gamePhase === 'ORBITING_BODY') {
    return {
      text: `${lead}The probe was lost and you are back in orbit. Say "land" again to try another landing.`,
    };
  }
  if (next.gamePhase === 'IN_TRANSIT') {
    return { text: `${lead}Ambush evaded — the pirates let you go and your transit has resumed.` };
  }
  if (next.gamePhase === 'PIRATE_LOSS') {
    return {
      text: `${lead}The pirates breached the hold. Say "continue" to accept the toll and resume your transit.`,
    };
  }
  return { text: `${lead}The d100 resolved the minigame.` };
}

/** Plan calling off the run on screen: the scan is yielded unscanned, the landing probe is lost. */
export function planMinigameAbort(state: GameState): CopilotPlan {
  if (state.gamePhase === 'MINIGAME' && state.minigames.active?.kind === SCAN_MINIGAME) {
    return actionPlan(
      state,
      'Abort the orbital scan and return to orbit',
      [{ type: 'MINIGAME_ABORT' }],
      () => ({ text: 'Scan aborted. The body is still unscanned — say "scan" to try again.' })
    );
  }
  if (state.gamePhase === 'MINIGAME' && traitsOf(state).onBody) {
    return actionPlan(
      state,
      'Abort the landing and return to orbit',
      [{ type: 'ABORT_LANDING' }],
      () => ({ text: 'Landing aborted. Back in orbit.' })
    );
  }
  return blockedPlan(
    'Abort',
    `Nothing to abort. Abort works during a landing run. You are on the ${phaseLabel(state)} screen.`
  );
}

/** Plan taking the d100 assist for the minigame currently on screen. */
export function planMinigameAssist(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'MINIGAME' || state.minigames.active === null) {
    return blockedPlan('Roll the d100', 'No minigame is on screen right now.');
  }
  return actionPlan(state, assistSummary(state), [{ type: 'MINIGAME_ASSIST' }], (next) =>
    assistReply(state, next)
  );
}
