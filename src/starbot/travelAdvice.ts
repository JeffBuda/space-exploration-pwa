/**
 * Travel and sell drafts for the advisor: getting to another system (or to a port to
 * sell the hold) from whatever screen the ship is on. Data in, words out: the runnable
 * first move — takeoff, back, undock, scan, select, warp, port, market, sell — is the
 * phrase the chat player then says.
 */
import { elementOf } from '@/playkit/autopilot/scoring';
import type { Objective, TravelReason } from '@/playkit/autopilot/objective';

export interface AdviceNames {
  readonly node: (nodeId: string) => string;
  readonly body: (bodyId: string) => string;
}

export interface AdviceScene {
  readonly names: AdviceNames;
  readonly gamePhase: string;
  /** A minigame has finished and its result waits to be claimed. */
  readonly resultHeld: boolean;
  readonly route: readonly string[];
  readonly bodyScanned: boolean;
  readonly selectedBodyId: string | null;
  readonly miningSymbol: string | null;
  readonly systemScanned: boolean;
  readonly frontierName: string | null;
  readonly scanAffordable: boolean;
  readonly extractionSeconds: number | null;
}

export interface Draft {
  readonly topic: string;
  readonly gentle: string;
  readonly specific: string;
  readonly explicit: string;
  readonly rationale: string;
  readonly utterance?: string;
}

export function elementList(symbols: readonly string[]): string {
  return symbols.map((symbol) => `${elementOf(symbol).name} (${symbol})`).join(', ');
}

const GENTLE: Readonly<Record<TravelReason, string>> = {
  CONTRACT: 'A delivery is waiting at another system.',
  CODEX_HINT: 'Another system looks promising for elements you have not found.',
  FRONTIER: 'There are uncharted systems nearby worth a look.',
  FINANCE: 'Your credits are running low, but your hold is not empty.',
};

function rationaleOf(reason: TravelReason): string {
  if (reason === 'CONTRACT') return 'Delivering a contract pays out credits.';
  if (reason === 'FINANCE') return 'Selling cargo pays the hourly maintenance bills.';
  return 'Reaching new systems is how you find new elements.';
}

function warpFirstMove(scene: AdviceScene): { readonly move: string; readonly via: string } | null {
  if (scene.gamePhase === 'LANDED_MINING') return { move: 'takeoff', via: 'Take off first' };
  if (scene.gamePhase === 'ORBITING_BODY')
    return { move: 'back', via: 'Return to the system hub first' };
  if (scene.gamePhase === 'SPACEPORT_MARKET' || scene.gamePhase === 'SPACEPORT_JOB_BOARD')
    return { move: 'undock', via: 'Leave the spaceport first' };
  return null;
}

export function travelDraft(
  objective: Extract<Objective, { kind: 'TRAVEL_TO' }>,
  scene: AdviceScene
): Draft {
  const place = scene.names.node(objective.nodeId);
  const plotted = scene.route.at(-1) === objective.nodeId;
  const topic = `travel:${objective.nodeId}`;
  const cost = `about ${Math.ceil(objective.energyCost)} EN`;
  const gentle = GENTLE[objective.reason];
  const rationale = rationaleOf(objective.reason);
  const found =
    objective.reason !== 'FINANCE' && objective.newSymbols.length > 0
      ? ` You could find ${elementList(objective.newSymbols)}.`
      : '';
  const stopLine =
    objective.reason === 'FINANCE'
      ? `${place} is the nearest port to sell your cargo, ${cost} away.`
      : `${place} is your best next stop, ${cost} away.${found}`;
  const firstMove = warpFirstMove(scene);
  if (firstMove !== null) {
    return {
      topic,
      gentle,
      specific: stopLine,
      explicit:
        objective.reason === 'FINANCE'
          ? `${firstMove.via} — ${place} is the port where you sell your cargo.`
          : `${firstMove.via} — ${place} is your next stop.`,
      rationale,
      utterance: firstMove.move,
    };
  }
  // From an unscanned system no lane is charted yet, so plotting a route is
  // refused; scanning this system is the move that opens the lanes. And when a
  // route is already plotted (even to another stop), warping its first leg is
  // the runnable move — plotting a new target may be refused for doubling back.
  const routePlotted = scene.route.length > 0;
  const scanFirst = !routePlotted && !scene.systemScanned;
  return {
    topic,
    gentle,
    specific: stopLine,
    explicit: plotted
      ? `Your route to ${place} is plotted. Fly it.`
      : routePlotted
        ? 'Fly your plotted route first.'
        : scanFirst
          ? 'Scan this system first to chart its lanes.'
          : objective.reason === 'FINANCE'
            ? `Chart a course to ${place} to sell your cargo, ${cost} away.`
            : `Chart a course to ${place}, ${cost} away.`,
    rationale,
    utterance: plotted || routePlotted ? 'warp' : scanFirst ? 'scan' : `select ${place}`,
  };
}

export function sellDraft(
  objective: Extract<Objective, { kind: 'SELL_CARGO' }>,
  scene: AdviceScene
): Draft {
  const holding = `${objective.quantity} ${elementList([objective.symbol])}`;
  const { symbol, quantity } = objective;
  let move: Pick<Draft, 'explicit' | 'utterance'>;
  if (scene.gamePhase === 'SPACEPORT_MARKET') {
    move = {
      explicit: `Sell your ${holding} at this market.`,
      utterance: `sell ${quantity} ${symbol}`,
    };
  } else if (scene.gamePhase === 'SPACEPORT_WELCOME') {
    move = { explicit: 'Open the market to sell your cargo.', utterance: 'market' };
  } else if (scene.gamePhase === 'SPACEPORT_JOB_BOARD') {
    move = { explicit: 'Leave the job board, then sell your cargo.', utterance: 'port' };
  } else if (scene.gamePhase === 'LANDED_MINING') {
    move = { explicit: `Take off first — then sell your ${holding}.`, utterance: 'takeoff' };
  } else if (scene.gamePhase === 'ORBITING_BODY') {
    move = {
      explicit: `Return to the system hub first — then sell your ${holding}.`,
      utterance: 'back',
    };
  } else {
    move = { explicit: 'Dock at the spaceport to sell your cargo.', utterance: 'port' };
  }
  return {
    topic: `sell-cargo:${symbol}`,
    gentle: 'Your hold carries cargo a port will pay for.',
    specific: `Selling your ${holding} would top up your credits.`,
    rationale: 'Selling cargo pays the hourly maintenance bills before they bite.',
    ...move,
  };
}
