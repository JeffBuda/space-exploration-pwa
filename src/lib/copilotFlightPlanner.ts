/**
 * Phase-aware gameplay commands for the Ship Co-Pilot: warp, abort, scan, orbit,
 * land, takeoff, mine, port, market, buy, sell and probe.
 *
 * Every planner states its phase / Energy / Credits guard in plain words; whatever
 * passes is realized with the exact reducer action the on-screen button dispatches.
 * The reducer stays the single source of truth for outcomes.
 */
import { lookup } from '@/lib/records';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import { formatDuration, getElementBySymbol } from '@/lib/game';
import { getPortMarket } from '@/lib/market';
import { PROBE_SPECS } from '@/lib/probeView';
import {
  SPACEPORT_PHASES,
  actionPlan,
  applyActions,
  blockedPlan,
  frontierCandidateIds,
  plural,
  selectedBodyOf,
  systemNameOf,
  wrongScreen,
} from './copilotPlanSupport';
import { planPhaseCommand } from './copilotPhasePlanner';
import {
  planMinigameAcknowledge,
  planMinigameAbort,
  planMinigameAssist,
} from './copilotMinigamePlanner';
import { routeSummaryOf } from './copilotRoutePlanner';
import { isTradeCommand, planTradeCommand } from './copilotTradePlanner';
import { planWait } from './copilotTimePlanner';
import type { CopilotCommand, CopilotPlan, FlightCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';

const WARP_PHASES: ReadonlySet<GamePhase> = new Set(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']);
const SYSTEM_SCAN_PHASES: ReadonlySet<GamePhase> = new Set([
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
]);

function planWarp(state: GameState): CopilotPlan {
  const intent = 'Engage warp';
  if (!WARP_PHASES.has(state.gamePhase)) {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Warp can only be engaged from a star system or a spaceport.')
    );
  }
  const route = routeSummaryOf(state);
  const leg = route.legs.at(0);
  if (!leg) return blockedPlan(intent, 'No route is plotted. Say "select <system>" first.');
  // Warp flies one hop at a time (the reducer gates the first leg), so only
  // that leg must be affordable now — a long plotted route between clusters
  // can total more energy than the tank holds yet still be flown hop by hop.
  if (leg.energyCost > state.currentEnergy) {
    return blockedPlan(
      intent,
      `The next hop needs ${leg.energyCost} EN but you have ${Math.floor(state.currentEnergy)} EN (short by ${formatEnergyNeeded(leg.energyCost - state.currentEnergy)} EN). Wait for Energy to regenerate or plot a shorter route.`
    );
  }
  const summary = `Engage warp — ${plural(route.legs.length, 'hop')}, ${route.totalEnergyCost} EN, ${formatDuration(route.totalDurationSeconds)}`;
  const action = {
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
  } as const;
  return actionPlan(state, summary, [action], () => ({
    text: `Warp engaged toward ${leg.toNodeName}. First hop: ${leg.energyCost} EN, ${formatDuration(leg.durationSeconds)}.`,
  }));
}

function planSystemScan(state: GameState): CopilotPlan {
  const name = systemNameOf(state, state.currentLocationId);
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  const intent = `Scan ${name} (${cost} EN) to chart nearby hyperlanes`;
  if (state.scannedSystemIds.includes(state.currentLocationId)) {
    return blockedPlan(intent, `${name} is already scanned.`);
  }
  if (state.currentEnergy < cost) {
    return blockedPlan(
      intent,
      `A system scan costs ${cost} EN but you have ${Math.floor(state.currentEnergy)} EN.`
    );
  }
  return actionPlan(state, intent, [{ type: 'SCAN_CURRENT_SYSTEM' }], () => ({
    text: `${name} scanned. Nearby hyperlanes are now charted.`,
    viewOnMap: true,
  }));
}

function planScan(state: GameState): CopilotPlan {
  if (state.gamePhase === 'ORBITING_BODY') {
    const body = selectedBodyOf(state);
    if (!body) return blockedPlan('Scan', 'No body is selected to scan.');
    if (state.scannedBodyIds.includes(body.id))
      return blockedPlan('Scan', `${body.name} is already scanned.`);
    const action = {
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: body.id },
    } as const;
    return actionPlan(state, `Scan ${body.name} with the Orbital Planet Scanr`, [action], (next) =>
      next.gamePhase === 'MINIGAME'
        ? {
            text: `Orbital scan of ${body.name} begun. Play the scan minigame, or say "roll" to take the d100.`,
          }
        : { text: `${body.name} scanned. Its minable elements are revealed.` }
    );
  }
  if (SYSTEM_SCAN_PHASES.has(state.gamePhase)) return planSystemScan(state);
  return blockedPlan(
    'Scan',
    wrongScreen(state, 'Scanning is available in a star system or while orbiting a body.')
  );
}

/**
 * Scan a frontier system (not the one you are in): charting it reveals its adjacent
 * systems. With no name, the one frontier on the chart is charted, several are listed
 * for the player to name, and none means there is nothing to chart.
 */
function planScanFrontier(state: GameState, systemId: string | undefined): CopilotPlan {
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  const intent = 'Scan a frontier system';
  if (!SYSTEM_SCAN_PHASES.has(state.gamePhase)) {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Charting a frontier works from a star system or a spaceport.')
    );
  }
  const candidates = frontierCandidateIds(state);
  let targetId: string | undefined;
  if (systemId !== undefined) {
    if (!state.revealedNodeIds.includes(systemId)) {
      return blockedPlan(
        intent,
        'That system is not on your chart yet, so there is no frontier to scan there. Say "chart" to see the systems you know.'
      );
    }
    if (!candidates.includes(systemId)) {
      const name = systemNameOf(state, systemId);
      const here = systemId === state.currentLocationId ? ' Say "scan" to scan this system.' : '';
      return blockedPlan(intent, `${name} is not an unscanned frontier system.${here}`);
    }
    targetId = systemId;
  } else if (candidates.length === 1) {
    targetId = candidates[0];
  } else if (candidates.length === 0) {
    const scanCurrent = state.scannedSystemIds.includes(state.currentLocationId)
      ? ''
      : ` Say "scan" to scan ${systemNameOf(state, state.currentLocationId)} and reveal its neighbours.`;
    return blockedPlan(
      intent,
      `No unscanned frontier system is on your chart right now.${scanCurrent} Say "chart" to see nearby systems.`
    );
  } else {
    const names = candidates.map((id) => systemNameOf(state, id)).join(', ');
    return blockedPlan(
      intent,
      `Frontier systems on your chart: ${names}. Say "scan frontier <system>" to chart one.`
    );
  }
  const name = systemNameOf(state, targetId);
  if (state.currentEnergy < cost) {
    return blockedPlan(
      intent,
      `Scanning frontier ${name} costs ${cost} EN but you have ${Math.floor(state.currentEnergy)} EN.`
    );
  }
  const summary = `Scan frontier ${name} (${cost} EN) to chart its lanes`;
  return actionPlan(
    state,
    summary,
    [{ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: targetId } }],
    (next) => {
      const fresh = next.revealedNodeIds.filter((id) => !state.revealedNodeIds.includes(id));
      const charted =
        fresh.length === 0
          ? 'No new systems beyond it.'
          : `Newly charted: ${fresh.map((id) => systemNameOf(next, id)).join(', ')}.`;
      return { text: `${name} scanned. ${charted}`, viewOnMap: true };
    }
  );
}

/** Guidance for a body that is charted but lives in another system than the ship. */
function bodyElsewhereText(state: GameState, bodyId: string): string {
  const home = Object.values(state.universeBodies)
    .flat()
    .find((candidate) => candidate.id === bodyId);
  if (!home) return 'That body is not in this system.';
  return `${home.name} is in ${systemNameOf(state, home.systemId)}, not here. Plot a route there first.`;
}

function planOrbit(state: GameState, bodyId: string): CopilotPlan {
  const here = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const body = here.find((candidate) => candidate.id === bodyId);
  const intent = `Fly to orbit ${body?.name ?? bodyId}`;
  const docked = SPACEPORT_PHASES.has(state.gamePhase);
  if (state.gamePhase !== 'STAR_SYSTEM_HUB' && !docked) {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Pick an orbit target from the star system screen.')
    );
  }
  if (!body) return blockedPlan(intent, bodyElsewhereText(state, bodyId));
  // A gated undock opens the password run instead of the hub: undock alone now, and
  // orbit after it — a SELECT_BODY here would abandon the run mid-hatch.
  if (docked && applyActions(state, [{ type: 'UNDOCK_TO_ORBIT' }]).gamePhase === 'MINIGAME') {
    return planPhaseCommand('undock', state);
  }
  const actions = docked
    ? [{ type: 'UNDOCK_TO_ORBIT' } as const, { type: 'SELECT_BODY', payload: { bodyId } } as const]
    : [{ type: 'SELECT_BODY', payload: { bodyId } } as const];
  const summary = docked ? `Undock and fly to orbit ${body.name}` : intent;
  return actionPlan(state, summary, actions, () => ({
    text: `Orbiting ${body.name}. Say "scan" to run the orbital scan of ${body.name}.`,
  }));
}

function planLand(state: GameState): CopilotPlan {
  const body = selectedBodyOf(state);
  if (state.gamePhase !== 'ORBITING_BODY' || !body) {
    return blockedPlan('Land', wrongScreen(state, 'Landing needs you to be orbiting a body.'));
  }
  const hazard = body.safety === 'Unsafe' ? ' WARNING: unsafe surface, expect hull loss.' : '';
  if (!state.scannedBodyIds.includes(body.id)) {
    return blockedPlan(`Land on ${body.name}`, 'Finish the orbital scan first — say "scan".');
  }
  return actionPlan(
    state,
    `Begin landing on ${body.name}${hazard}`,
    [{ type: 'APPROACH_LANDING' }],
    () => ({ text: `Landing begun on ${body.name}.${hazard}` })
  );
}

function planTakeoff(state: GameState): CopilotPlan {
  if (state.gamePhase !== 'LANDED_MINING') {
    return blockedPlan('Take off', wrongScreen(state, 'You are not on a surface.'));
  }
  return actionPlan(state, 'Take off and return to orbit', [{ type: 'TAKE_OFF' }], () => ({
    text: 'Lifted off. Back in orbit.',
  }));
}

/** Why mining cannot start on this screen, or null when the ship is landed and may mine. */
export function miningBlock(state: GameState): string | null {
  return state.gamePhase === 'LANDED_MINING'
    ? null
    : wrongScreen(state, 'Mining needs a landing on a safe body.');
}

/** The element symbols the selected body offers for mining. */
export function minableElementsOf(state: GameState): readonly string[] {
  return selectedBodyOf(state)?.minableElements ?? [];
}

function planMine(state: GameState, symbol: string): CopilotPlan {
  const element = getElementBySymbol(symbol);
  const label = element ? `${element.name} (${symbol})` : symbol;
  const intent = `Mine ${label}`;
  const blocked = miningBlock(state);
  if (blocked !== null) return blockedPlan(intent, blocked);
  const minable = minableElementsOf(state);
  if (!minable.includes(symbol)) {
    return blockedPlan(
      intent,
      `${label} is not minable here. Available: ${minable.join(', ') || 'none'}.`
    );
  }
  return actionPlan(
    state,
    intent,
    [{ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } }],
    () => ({ text: `Mining ${label}. Cargo fills as each extraction cycle completes.` })
  );
}

function planPort(state: GameState): CopilotPlan {
  const name = systemNameOf(state, state.currentLocationId);
  const intent = `Dock at the ${name} spaceport`;
  const phase = state.gamePhase;
  if (phase === 'SPACEPORT_WELCOME') return blockedPlan(intent, 'You are already docked.');
  if (phase === 'SPACEPORT_MARKET') {
    return actionPlan(
      state,
      'Leave the market for the spaceport',
      [{ type: 'LEAVE_MARKET' }],
      () => ({ text: 'Back at the spaceport concourse.' })
    );
  }
  if (phase === 'SPACEPORT_JOB_BOARD') {
    return actionPlan(state, 'Leave the job board', [{ type: 'LEAVE_JOB_BOARD' }], () => ({
      text: 'Back at the spaceport concourse.',
    }));
  }
  if (phase !== 'STAR_SYSTEM_HUB') {
    return blockedPlan(intent, wrongScreen(state, 'Docking starts from the star system screen.'));
  }
  if (!lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport) {
    return blockedPlan(intent, `${name} has no spaceport.`);
  }
  return actionPlan(
    state,
    intent,
    [{ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }],
    () => ({ text: `Docked at ${name}.` })
  );
}

function planMarket(state: GameState): CopilotPlan {
  const intent = 'Open the spaceport market';
  if (state.gamePhase === 'SPACEPORT_WELCOME') {
    return actionPlan(state, intent, [{ type: 'ENTER_MARKET' }], () => ({
      text: 'Market open. Try "buy 3 <element>" or "sell 3 <element>".',
    }));
  }
  if (state.gamePhase === 'SPACEPORT_MARKET')
    return blockedPlan(intent, 'You are already in the market.');
  return blockedPlan(intent, wrongScreen(state, 'Dock first — say "port" — then open the market.'));
}

/** Credits a purchase costs at the current port, or null when the command is not a purchase. */
export function buyTotalCredits(command: CopilotCommand, state: GameState): number | null {
  if (command.kind === 'buy_probe') {
    return PROBE_SPECS[command.tierId].costCredits * command.quantity;
  }
  if (command.kind !== 'buy') return null;
  const ask = getPortMarket(state.currentLocationId).prices[command.symbol].ask;
  return Math.floor(ask * command.quantity);
}

function planPlayCargoSnag(state: GameState): CopilotPlan {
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

function isEndgameFlight(command: FlightCommand): command is EndgameFlightCommand {
  return (
    command.kind === 'continue_endless' ||
    command.kind === 'new_run' ||
    command.kind === 'play_cargo_snag'
  );
}

function planEndgameFlight(command: EndgameFlightCommand, state: GameState): CopilotPlan {
  if (command.kind === 'play_cargo_snag') return planPlayCargoSnag(state);
  return planPhaseCommand(command.kind, state);
}

/** Resolve one gameplay command against `state`. */
export function planFlightCommand(command: FlightCommand, state: GameState): CopilotPlan {
  if (isTradeCommand(command)) return planTradeCommand(command, state);
  if (isEndgameFlight(command)) return planEndgameFlight(command, state);
  switch (command.kind) {
    case 'warp':
      return planWarp(state);
    case 'abort':
      return planMinigameAbort(state);
    case 'scan':
      return planScan(state);
    case 'scan_frontier':
      return planScanFrontier(state, command.systemId);
    case 'orbit':
      return planOrbit(state, command.bodyId);
    case 'land':
      return planLand(state);
    case 'takeoff':
      return planTakeoff(state);
    case 'mine':
      return planMine(state, command.symbol);
    case 'port':
      return planPort(state);
    case 'market':
      return planMarket(state);
    case 'start':
    case 'undock':
    case 'back':
    case 'leave':
    case 'continue':
      return planPhaseCommand(command.kind, state);
    case 'wait':
      return planWait(state, command.seconds);
    case 'roll':
      return planMinigameAssist(state);
    case 'acknowledge_result':
      return planMinigameAcknowledge(state);
  }
}
