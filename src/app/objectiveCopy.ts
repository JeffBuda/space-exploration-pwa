import type { Objective } from '@/playkit/autopilot/objective';
import { formatDuration } from '@/lib/game';
import { formatEnergyNeeded } from '@/lib/hudFormat';

export interface ObjectiveNames {
  readonly node: (nodeId: string) => string;
  readonly body: (bodyId: string) => string;
}

export interface ObjectiveCopy {
  readonly title: string;
  readonly detail: string;
}

function symbolList(symbols: readonly string[]): string {
  return symbols.length > 0 ? `New: ${symbols.join(', ')}` : 'Nothing new here';
}

function travelDetail(objective: Extract<Objective, { kind: 'TRAVEL_TO' }>): string {
  const cost = `${formatEnergyNeeded(objective.energyCost)} EN`;
  if (objective.reason === 'CONTRACT') return `Delivery destination · ${cost}`;
  if (objective.reason === 'FRONTIER') return `Unscanned frontier · ${cost}`;
  if (objective.reason === 'FINANCE') return `Port to sell cargo · ${cost}`;
  if (objective.newSymbols.length === 0) return `Nothing new known · ${cost}`;
  return `${symbolList(objective.newSymbols)} · ${cost}`;
}

/** Player-facing words for an objective. Engine and playkit return data only. */
export function describeObjective(objective: Objective, names: ObjectiveNames): ObjectiveCopy {
  switch (objective.kind) {
    case 'EVADE_PIRATES':
      return {
        title: 'Evade the pirates',
        detail: 'Tune the jammer to the red signal, or roll d100.',
      };
    case 'COMPLETE_CONTRACT':
      return { title: 'Deliver your contract', detail: 'Turn it in here for the payout.' };
    case 'TAKE_LOAN':
      return {
        title: 'Take a bank loan',
        detail: 'Credits are low — borrow at the spaceport bank before the next bills land.',
      };
    case 'SELL_CARGO':
      return {
        title: 'Sell your cargo',
        detail: `Sell ${objective.quantity} ${objective.symbol} at the spaceport.`,
      };
    case 'MINE':
      return {
        title: `Mine ${names.body(objective.bodyId)}`,
        detail: symbolList(objective.newSymbols),
      };
    case 'SCAN_BODY':
      return {
        title: `Scan ${names.body(objective.bodyId)}`,
        detail: symbolList(objective.newSymbols),
      };
    case 'TRAVEL_TO':
      return {
        title: `Travel to ${names.node(objective.nodeId)}`,
        detail: travelDetail(objective),
      };
    case 'SCAN_SYSTEM':
      return { title: 'Scan this system', detail: 'Reveals the lanes out of it.' };
    case 'ARRIVING':
      return {
        title: `Arriving at ${names.node(objective.nodeId)}`,
        detail: `${formatDuration(Math.ceil(objective.secondsLeft))} left`,
      };
    case 'WAIT_FOR_ENERGY':
      return {
        title: 'Wait for energy',
        detail: `Need ${formatEnergyNeeded(objective.needed)} EN · about ${formatDuration(objective.seconds)}`,
      };
    case 'ACKNOWLEDGE_PIRATE_LOSS':
      return { title: 'Accept the pirate toll', detail: 'Continue your transit.' };
    case 'END_GAME':
      return {
        title: 'Screenshot your run',
        detail: 'for later, then Start New Run…',
      };
    case 'EXPLORE_FREELY':
      return { title: 'Explore freely', detail: 'Nothing left to chase.' };
  }
}
