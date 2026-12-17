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
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import type { CopilotPlan, FlightCommand } from './copilotTypes';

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

export function planPlayCargoSnag(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'SPACEPORT_WELCOME') {
    return blockedPlan(
      'Play Cargo Snag',
      wrongScreen(
        state,
        'Cargo Snag starts from the spaceport concourse — say "port" to dock first.'
      )
    );
  }
  return actionPlan(
    state,
    'Play Cargo Snag',
    [{ type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } }],
    () => ({
      text: 'Cargo Snag started. Match an element triplet to win a unit of cargo, or say "roll" for the d100.',
    })
  );
}

type EndgameFlightCommand = Extract<
  FlightCommand,
  { readonly kind: 'continue_endless' | 'new_run' | 'play_cargo_snag' }
>;

export function isEndgameFlight(command: FlightCommand): command is EndgameFlightCommand {
  return (
    command.kind === 'continue_endless' ||
    command.kind === 'new_run' ||
    command.kind === 'play_cargo_snag'
  );
}

export function planEndgameFlight(command: EndgameFlightCommand, state: GameState): CopilotPlan {
  if (command.kind === 'play_cargo_snag') return planPlayCargoSnag(state);
  return planPhaseCommand(command.kind, state);
}

/** A `leave` with nowhere to step back to: say so, and offer what does fit this screen. */
function leaveBlocked(message: string, ideas: readonly string[]): CopilotPlan {
  return blockedPlan('Leave', `${message} Try: ${ideas.join('; ')}.`);
}

/**
 * Step one level back, whatever that means here: take off from a landed surface,
 * return to the system hub from orbit, or undock from a spaceport. Everywhere else
 * there is no step back, so the reply names what fits instead.
 */
export function planLeave(state: GameState): CopilotPlan {
  if (state.gamePhase === 'LANDED_MINING') {
    const body = selectedBodyOf(state);
    const where = body ? ` from ${body.name}` : ' from the surface';
    return actionPlan(
      state,
      `Leave the surface${where} and take off`,
      [{ type: 'TAKE_OFF' }],
      () => ({
        text: 'Lifted off. Back in orbit — say "leave" again to return to the system hub.',
      })
    );
  }
  if (state.gamePhase === 'ORBITING_BODY') {
    return actionPlan(
      state,
      'Leave orbit and return to the star system hub',
      [{ type: 'BACK_TO_SYSTEM' }],
      () => ({
        text: 'Back at the star system hub. Say "chart" for nearby systems or "select <system>" to plot a warp.',
      })
    );
  }
  if (SPACEPORT_PHASES.has(state.gamePhase)) return planUndock(state);
  if (state.gamePhase === 'STAR_SYSTEM_HUB') {
    const name = systemNameOf(state, state.currentLocationId);
    const ideas: string[] = ['"chart"'];
    if (!state.scannedSystemIds.includes(state.currentLocationId)) ideas.push('"scan"');
    if (lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport) ideas.push('"port"');
    ideas.push('"orbit <body>"', '"select <system>" then "warp" to leave the system', '"status"');
    return leaveBlocked(
      `You are already at the ${name} star system hub — there is no step back from here. To leave the system, plot a route and warp.`,
      ideas
    );
  }
  if (state.gamePhase === 'IN_TRANSIT') {
    return leaveBlocked('You are mid-hop and cannot leave transit.', ['"status"', '"wait"']);
  }
  if (state.gamePhase === 'MINIGAME' && state.minigames.pendingResult) {
    return leaveBlocked('A finished result is waiting to be claimed first.', [
      '"acknowledge result"',
    ]);
  }
  if (state.gamePhase === 'MINIGAME') {
    return leaveBlocked('A run is in progress, so there is nowhere to step back to yet.', [
      '"roll" for the d100 assist',
      '"abort" to abandon a landing run',
    ]);
  }
  if (state.gamePhase === 'PIRATE_LOSS') {
    return leaveBlocked('The pirate toll is still open.', ['"continue" to accept it']);
  }
  if (state.gamePhase === 'INSTALL_GATE') {
    return leaveBlocked('The install has not finished, so there is nowhere to go yet.', [
      '"start"',
    ]);
  }
  return leaveBlocked('The run is over, so there is nowhere to leave to.', ['"status"', '"goals"']);
}

/** Routes the phase-plumbing flight commands to their planners. */
export function planPhaseCommand(
  kind: 'start' | 'undock' | 'back' | 'leave' | 'continue' | 'continue_endless' | 'new_run',
  state: GameState
): CopilotPlan {
  switch (kind) {
    case 'start':
      return planStart(state);
    case 'undock':
      return planUndock(state);
    case 'back':
      return planBack(state);
    case 'leave':
      return planLeave(state);
    case 'continue':
      return planContinueAfterPirateLoss(state);
    case 'continue_endless':
      return planContinueEndless(state);
    case 'new_run':
      return planNewRun(state);
  }
}
