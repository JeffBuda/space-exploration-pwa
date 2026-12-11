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
import { formatCredits, formatDuration, getElementBySymbol } from '@/lib/game';
import { getPortMarket } from '@/lib/market';
import { PROBE_SPECS, formatProbeLaunch, getLaunchError } from '@/lib/probeView';
import {
  SPACEPORT_PHASES,
  actionPlan,
  blockedPlan,
  phaseLabel,
  plural,
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import { planPhaseCommand } from './copilotPhasePlanner';
import { planMinigameAssist } from './copilotMinigamePlanner';
import { routeSummaryOf } from './copilotRoutePlanner';
import { planWait } from './copilotTimePlanner';
import type { CopilotCommand, CopilotPlan, FlightCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';

type SingleKind<K extends FlightCommand['kind']> = Extract<FlightCommand, { kind: K }>;

const WARP_PHASES: ReadonlySet<GamePhase> = new Set(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']);
const SYSTEM_SCAN_PHASES: ReadonlySet<GamePhase> = new Set([
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
]);

/** One tap of the cadence clicker: the smallest legal time skip. */
const ONE_TAP = { type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } } as const;

function wrongScreen(state: GameState, needs: string): string {
  return `${needs} You are on the ${phaseLabel(state)} screen.`;
}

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
  if (!route.canAfford) {
    return blockedPlan(
      intent,
      `The route needs ${route.totalEnergyCost} EN but you have ${Math.floor(state.currentEnergy)} EN (short by ${formatEnergyNeeded(route.energyShortfall)} EN). Wait for Energy to regenerate or plot a shorter route.`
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

function planAbort(state: GameState): CopilotPlan {
  if (state.gamePhase === 'LANDING_APPROACH') {
    return actionPlan(
      state,
      'Abort the descent and return to orbit',
      [{ type: 'ABORT_LANDING' }],
      () => ({ text: 'Descent aborted. Back in orbit.' })
    );
  }
  return blockedPlan(
    'Abort',
    wrongScreen(state, 'Nothing to abort. Abort works during a landing descent.')
  );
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
    const done = state.selectedBodyId && state.scannedBodyIds.includes(state.selectedBodyId);
    if (done) return blockedPlan('Accelerate the scan', 'The orbital scan is already complete.');
    return actionPlan(state, 'Accelerate the orbital scan (one tap)', [ONE_TAP], (next) => ({
      text: `Scan accelerated. ${Math.ceil(next.scanRemainingSeconds)}s remaining.`,
    }));
  }
  if (SYSTEM_SCAN_PHASES.has(state.gamePhase)) return planSystemScan(state);
  return blockedPlan(
    'Scan',
    wrongScreen(state, 'Scanning is available in a star system or while orbiting a body.')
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
  const actions = docked
    ? [{ type: 'UNDOCK_TO_ORBIT' } as const, { type: 'SELECT_BODY', payload: { bodyId } } as const]
    : [{ type: 'SELECT_BODY', payload: { bodyId } } as const];
  const summary = docked ? `Undock and fly to orbit ${body.name}` : intent;
  return actionPlan(state, summary, actions, () => ({
    text: `Orbiting ${body.name}. The orbital scan has started — say "scan" to speed it up.`,
  }));
}

function planLand(state: GameState): CopilotPlan {
  const body = selectedBodyOf(state);
  if (state.gamePhase === 'LANDING_APPROACH') {
    return actionPlan(state, 'Accelerate the descent (one tap)', [ONE_TAP], (next) => ({
      text: `Descent accelerated. ${Math.ceil(next.descentRemainingSeconds)}s remaining.`,
    }));
  }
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
    () => ({ text: `Descending to ${body.name}.${hazard}` })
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

function planTrade(state: GameState, command: SingleKind<'buy' | 'sell'>): CopilotPlan {
  const { symbol, quantity } = command;
  const buying = command.kind === 'buy';
  const element = getElementBySymbol(symbol);
  const price = getPortMarket(state.currentLocationId).prices[symbol];
  const label = `${element?.name ?? symbol} (${symbol})`;
  const unit = buying ? price.ask : price.bid;
  const total = Math.floor(unit * quantity);
  const intent = `${buying ? 'Buy' : 'Sell'} ${quantity} ${label} @ ${unit} CR = ${total} CR`;
  if (state.gamePhase !== 'SPACEPORT_MARKET') {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Trading needs the spaceport market — say "port", then "market".')
    );
  }
  if (buying && state.credits < total) {
    return blockedPlan(
      intent,
      `That costs ${total} CR but you have ${formatCredits(state.credits)} CR.`
    );
  }
  if (!buying && (state.cargo[symbol] ?? 0) < quantity) {
    return blockedPlan(intent, `You only hold ${state.cargo[symbol] ?? 0} ${label}.`);
  }
  const trade = {
    type: 'EXECUTE_TRADE',
    payload: {
      direction: buying ? 'BUY' : 'SELL',
      symbol,
      quantity,
      price: unit,
      atomicNumber: price.atomicNumber,
    },
  } as const;
  return actionPlan(state, intent, [trade], (next) => ({
    text: `${buying ? 'Bought' : 'Sold'} ${quantity} ${label} for ${total} CR. Credits: ${formatCredits(next.credits)} CR.`,
  }));
}

function planBuyProbe(state: GameState, command: SingleKind<'buy_probe'>): CopilotPlan {
  const { tierId, quantity } = command;
  const { name, costCredits } = PROBE_SPECS[tierId];
  const total = costCredits * quantity;
  const intent = `Buy ${quantity} ${name}${quantity === 1 ? '' : 's'} @ ${costCredits} CR = ${total} CR`;
  if (state.gamePhase !== 'SPACEPORT_MARKET') {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Probes are sold in the spaceport market — say "port", then "market".')
    );
  }
  if (state.credits < total) {
    return blockedPlan(
      intent,
      `That costs ${total} CR but you have ${formatCredits(state.credits)} CR.`
    );
  }
  const buys = Array.from({ length: quantity }, () => ({
    type: 'BUY_PROBE' as const,
    payload: { tierId },
  }));
  return actionPlan(state, intent, buys, (next) => ({
    text: `Bought ${quantity} ${name}${quantity === 1 ? '' : 's'} for ${total} CR. You now hold ${next.probes[tierId]}.`,
  }));
}

function planProbe(state: GameState, command: SingleKind<'probe'>): CopilotPlan {
  const { tierId, direction } = command;
  const intent = formatProbeLaunch(tierId, direction);
  const blocked = getLaunchError(state, tierId, direction);
  if (blocked) return blockedPlan(intent, blocked);
  return actionPlan(
    state,
    intent,
    [{ type: 'LAUNCH_PROBE', payload: { tierId, direction } }],
    () => ({ text: `${intent}. Watch the Nav map for its reports.`, viewOnMap: true })
  );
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

/** Resolve one gameplay command against `state`. */
export function planFlightCommand(command: FlightCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'warp':
      return planWarp(state);
    case 'abort':
      return planAbort(state);
    case 'scan':
      return planScan(state);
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
    case 'buy':
    case 'sell':
      return planTrade(state, command);
    case 'buy_probe':
      return planBuyProbe(state, command);
    case 'probe':
      return planProbe(state, command);
    case 'start':
    case 'undock':
    case 'back':
    case 'continue':
      return planPhaseCommand(command.kind, state);
    case 'wait':
      return planWait(state, command.seconds);
    case 'roll':
      return planMinigameAssist(state);
  }
}
