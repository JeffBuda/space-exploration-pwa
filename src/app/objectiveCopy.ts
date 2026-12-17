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

export interface ObjectiveElaboration {
  /** Fuller player-facing explanation of the step. */
  readonly explanation: string;
  /** How the step advances Mission completion or a successful end game. */
  readonly missionConnection: string;
  /** Label for the elaboration modal's primary (go) action. */
  readonly primaryLabel: string;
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

/** Fuller words for an objective, shown in the Next-strip elaboration modal. */
export function describeObjectiveElaboration(
  objective: Objective,
  names: ObjectiveNames
): ObjectiveElaboration {
  switch (objective.kind) {
    case 'EVADE_PIRATES':
      return {
        explanation:
          'Pirates have ambushed your transit. Play the jammer minigame, tune it to the red signal, or take a d100 roll to break free.',
        missionConnection:
          'Clearing the ambush lets you finish the transit so you can deliver contracts, reach markets, and keep the run alive toward the end game.',
        primaryLabel: 'Evade pirates',
      };
    case 'COMPLETE_CONTRACT':
      return {
        explanation:
          'You have a deliverable contract waiting at this spaceport. Hand it in at the Missions panel to collect the payout and close the contract.',
        missionConnection:
          'Each delivery is direct Mission progress and pays the credits and reputation you need for a successful end game.',
        primaryLabel: 'Turn in contract',
      };
    case 'TAKE_LOAN':
      return {
        explanation:
          'Credits are running low and bills are due. Borrow from the spaceport bank to cover your obligations and avoid insolvency.',
        missionConnection:
          'Staying solvent keeps you flying long enough to complete missions and reach the end game.',
        primaryLabel: 'Take a loan',
      };
    case 'SELL_CARGO':
      return {
        explanation: `Your hold carries ${objective.quantity} ${objective.symbol}, and this port lists it for sale. Sell it here to free space and raise credits.`,
        missionConnection:
          'Converting cargo to credits funds fuel, repairs, and the contract deliveries that close out your run.',
        primaryLabel: 'Sell cargo',
      };
    case 'MINE':
      return {
        explanation: `Land on ${names.body(objective.bodyId)} and run the mining cycle to extract its elements. Each extraction reveals new resources.`,
        missionConnection:
          'Mined elements fill Codex entries and sell for credits, building the resource base you need to finish missions.',
        primaryLabel: 'Mine body',
      };
    case 'SCAN_BODY':
      return {
        explanation: `Orbit ${names.body(objective.bodyId)} and run a surface scan to reveal what elements it holds. Scanned bodies appear on your map for future mining.`,
        missionConnection:
          'Every scan fills in the Codex and unlocks mining targets, advancing both discovery and Mission completion.',
        primaryLabel: 'Scan body',
      };
    case 'TRAVEL_TO': {
      const cost = `costing ${formatEnergyNeeded(objective.energyCost)} EN`;
      const reason = (): string => {
        if (objective.reason === 'CONTRACT') return 'a delivery destination';
        if (objective.reason === 'CODEX_HINT') return 'a Codex hint';
        if (objective.reason === 'FRONTIER') return 'an unscanned frontier system';
        if (objective.reason === 'FINANCE') return 'the nearest port that buys your cargo';
        return 'a system worth reaching';
      };
      return {
        explanation: `Plot a route to ${names.node(objective.nodeId)}, ${reason()}, ${cost}.`,
        missionConnection: (() => {
          if (objective.reason === 'CONTRACT')
            return 'Delivering the contract is direct Mission progress and pays for end game.';
          if (objective.reason === 'CODEX_HINT')
            return 'Following a Codex hint expands your map and uncovers the discoveries that drive Mission completion.';
          if (objective.reason === 'FRONTIER')
            return 'Charting new systems reveals resources and lanes, advancing discovery and end-game readiness.';
          return 'Selling cargo funds fuel and repairs, keeping you solvent to complete missions.';
        })(),
        primaryLabel: 'Plot route',
      };
    }
    case 'SCAN_SYSTEM':
      return {
        explanation:
          'Run a system scan to reveal the lanes out of this system so you can plot a course onward.',
        missionConnection:
          'Revealing lanes is required to reach contract destinations and markets — no route, no Mission progress.',
        primaryLabel: 'Scan system',
      };
    case 'ARRIVING':
      return {
        explanation: `Your ship is in transit and will arrive at ${names.node(objective.nodeId)} shortly. Wait for the hop to complete.`,
        missionConnection:
          'Completing the transit puts you at the delivery point or port where the next mission step awaits.',
        primaryLabel: 'Wait for arrival',
      };
    case 'WAIT_FOR_ENERGY':
      return {
        explanation:
          "You don't have enough EN for the next action. Wait for energy to regenerate before you can travel, mine, or scan.",
        missionConnection:
          'Regenerating energy lets you execute the next mission-critical action — travel, mine, or deliver — without stalling the run.',
        primaryLabel: 'Wait for energy',
      };
    case 'ACKNOWLEDGE_PIRATE_LOSS':
      return {
        explanation:
          'A pirate toll took part of your cargo or credits. Acknowledge the loss to clear the flag and continue your transit.',
        missionConnection:
          'Clearing the pirate-loss flag lets you resume flying so you can still complete missions and reach the end game.',
        primaryLabel: 'Accept toll',
      };
    case 'END_GAME':
      return {
        explanation:
          'You have reached the end-game screen. Take a screenshot of your run for the record, then start a new run.',
        missionConnection:
          'This marks a successful end-game state — your run is complete and ready to be judged.',
        primaryLabel: 'View end game',
      };
    case 'EXPLORE_FREELY':
      return {
        explanation:
          'There are no outstanding leads, contracts, or unscanned targets. You are free to explore however you like.',
        missionConnection:
          'No mission-critical task remains — enjoy the sandbox, or start a new run to chase a fresh end game.',
        primaryLabel: 'Explore',
      };
  }
}
