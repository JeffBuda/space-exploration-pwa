/**
 * Phase-plumbing commands for the Ship Co-Pilot: finishing the install gate, undocking,
 * returning from orbit to the system hub, and accepting a pirate toll. Each states its
 * phase guard in plain words and plans the exact reducer action the on-screen button
 * dispatches; the reducer stays the single source of truth for outcomes.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  SPACEPORT_PHASES,
  actionPlan,
  blockedPlan,
  phaseLabel,
  systemNameOf,
} from './copilotPlanSupport';
import type { CopilotPlan } from './copilotTypes';

function wrongScreen(state: GameState, needs: string): string {
  return `${needs} You are on the ${phaseLabel(state)} screen.`;
}

export function planStart(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'INSTALL_GATE') {
    return blockedPlan(
      'Start run',
      wrongScreen(state, 'The run has already started. There is no install to finish.')
    );
  }
  return actionPlan(
    state,
    'Finish the install and start a new run at Sol',
    [{ type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } }],
    () => ({
      text: 'Install finished. A new run starts at Sol — scan the system to chart its lanes.',
    })
  );
}

export function planUndock(state: GameState): CopilotPlan {
  if (!SPACEPORT_PHASES.has(state.gamePhase)) {
    return blockedPlan(
      'Undock',
      wrongScreen(state, 'Undocking is for a docked ship. Say "port" to dock first.')
    );
  }
  const name = systemNameOf(state, state.currentLocationId);
  return actionPlan(
    state,
    `Undock from ${name} spaceport`,
    [{ type: 'UNDOCK_TO_ORBIT' }],
    (next) => ({
      text:
        next.gamePhase === 'MINIGAME'
          ? 'The hatch stays shut: you forgot your ship power-up password, so its run has begun. Breach it, or take the d100 roll, to undock.'
          : `Undocked from ${name}. You are in the star system now.`,
    })
  );
}

export function planBack(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'ORBITING_BODY') {
    return blockedPlan(
      'Back to system',
      wrongScreen(state, 'Returning to the system hub works while orbiting a body.')
    );
  }
  return actionPlan(state, 'Return to the star system hub', [{ type: 'BACK_TO_SYSTEM' }], () => ({
    text: 'Back at the star system hub.',
  }));
}

export function planContinueAfterPirateLoss(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'PIRATE_LOSS') {
    return blockedPlan(
      'Continue',
      wrongScreen(
        state,
        'There is no pirate toll to accept right now. Say "continue" after a pirate loss.'
      )
    );
  }
  // The toll settles the leg in flight: its destination, not the system the ship
  // departed from (currentLocationId only changes on arrival), decides docking.
  const destinationId = state.activeHop?.toNodeId ?? state.currentLocationId;
  const destinationHasSpaceport = lookup(state.universeNodes, destinationId)?.hasSpaceport ?? false;
  return actionPlan(
    state,
    'Accept the pirate toll and continue',
    [{ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport } }],
    () => ({ text: 'Toll accepted. Continuing your transit.' })
  );
}

export function planContinueEndless(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'END_GAME') {
    return blockedPlan(
      'Continue endless',
      wrongScreen(state, 'Endless Mode opens only after the Codex victory.')
    );
  }
  if (state.endGameOutcome?.outcome === 'BANKRUPTCY') {
    return blockedPlan(
      'Continue endless',
      'This run ended in bankruptcy, so it cannot continue. Say "new run" to start again.'
    );
  }
  return actionPlan(
    state,
    'Keep playing this sector in Endless Mode',
    [{ type: 'CONTINUE_ENDLESS_MODE' }],
    () => ({ text: 'Endless Mode — same sector, fresh chart at Sol. Keep exploring!' })
  );
}

export function planNewRun(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'END_GAME') {
    return blockedPlan(
      'New run',
      wrongScreen(state, 'A new run can only be started once this run has ended.')
    );
  }
  return actionPlan(
    state,
    'Erase this run and start a new one',
    [{ type: 'RESET_NEW_RUN' }],
    () => ({ text: 'New run started at Sol spaceport in a new sector.' })
  );
}

/** Routes the phase-plumbing flight commands to their planners. */
export function planPhaseCommand(
  kind: 'start' | 'undock' | 'back' | 'continue' | 'continue_endless' | 'new_run',
  state: GameState
): CopilotPlan {
  switch (kind) {
    case 'start':
      return planStart(state);
    case 'undock':
      return planUndock(state);
    case 'back':
      return planBack(state);
    case 'continue':
      return planContinueAfterPirateLoss(state);
    case 'continue_endless':
      return planContinueEndless(state);
    case 'new_run':
      return planNewRun(state);
  }
}
