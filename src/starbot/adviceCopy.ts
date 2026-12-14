/** Player-facing words for an objective, at each hint level. Data in, text out: nothing is dispatched. */
import { elementOf } from '@/playkit/autopilot/scoring';
import { formatDuration } from '@/playkit/formatters';
import type { Objective } from '@/playkit/autopilot/objective';
import type { CopilotHint, HintLevel } from '@/lib/copilotTypes';

export interface AdviceNames {
  readonly node: (nodeId: string) => string;
  readonly body: (bodyId: string) => string;
}

/** What the advisor knows about the live screen that the objective itself does not say. */
export interface AdviceScene {
  readonly names: AdviceNames;
  readonly gamePhase: string;
  /** The stops of the plotted route, in order. */
  readonly route: readonly string[];
  /** Whether the current body's orbital scan is already done. */
  readonly bodyScanned: boolean;
  /** The element currently being mined on this surface, if any. */
  readonly miningSymbol: string | null;
  /** Whether this system's hyperlanes are charted (a route can be plotted only then). */
  readonly systemScanned: boolean;
  /** Name of the nearest unscanned frontier system on the chart, or null when there is none. */
  readonly frontierName: string | null;
  /** Whether the ship can afford a system/frontier scan (the scan's Energy cost). */
  readonly scanAffordable: boolean;
  /** Seconds left in the current extraction cycle while mining, else null. */
  readonly extractionSeconds: number | null;
}

/** One piece of advice at every level. Only the explicit level offers `utterance`. */
interface Draft {
  readonly topic: string;
  readonly gentle: string;
  readonly specific: string;
  readonly explicit: string;
  readonly rationale: string;
  readonly utterance?: string;
}

const NEW_ELEMENTS = 'Each new element fills your Codex, which is how you win.';

/** The phrase that runs a timer to its end: the wait command takes whole seconds. */
function waitPhrase(seconds: number): string {
  const whole = Math.max(1, Math.ceil(seconds));
  return `wait ${whole} ${whole === 1 ? 'second' : 'seconds'}`;
}

function timeLeft(seconds: number): string {
  return formatDuration(Math.max(1, Math.ceil(seconds)));
}

function elementList(symbols: readonly string[]): string {
  return symbols.map((symbol) => `${elementOf(symbol).name} (${symbol})`).join(', ');
}

function travelDraft(
  objective: Extract<Objective, { kind: 'TRAVEL_TO' }>,
  scene: AdviceScene
): Draft {
  const place = scene.names.node(objective.nodeId);
  const plotted = scene.route.at(-1) === objective.nodeId;
  const topic = `travel:${objective.nodeId}`;
  const cost = `about ${Math.ceil(objective.energyCost)} EN`;
  const gentle = {
    CONTRACT: 'A delivery is waiting at another system.',
    CODEX_HINT: 'Another system looks promising for elements you have not found.',
    FRONTIER: 'There are uncharted systems nearby worth a look.',
  }[objective.reason];
  const found =
    objective.newSymbols.length > 0 ? ` You could find ${elementList(objective.newSymbols)}.` : '';
  // Warp engages only from the hub or the port welcome screen, so on every other
  // screen the runnable first move is the one that gets the ship back there.
  const firstMove =
    scene.gamePhase === 'LANDED_MINING'
      ? { move: 'takeoff', via: 'Take off first' }
      : scene.gamePhase === 'ORBITING_BODY'
        ? { move: 'back', via: 'Return to the system hub first' }
        : scene.gamePhase === 'SPACEPORT_MARKET' || scene.gamePhase === 'SPACEPORT_JOB_BOARD'
          ? { move: 'undock', via: 'Leave the spaceport first' }
          : null;
  if (firstMove !== null) {
    return {
      topic,
      gentle,
      specific: `${place} is your best next stop, ${cost} away.${found}`,
      explicit: `${firstMove.via} — ${place} is your next stop.`,
      rationale:
        objective.reason === 'CONTRACT'
          ? 'Delivering a contract pays out credits.'
          : 'Reaching new systems is how you find new elements.',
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
    specific: `${place} is your best next stop, ${cost} away.${found}`,
    explicit: plotted
      ? `Your route to ${place} is plotted. Fly it.`
      : routePlotted
        ? 'Fly your plotted route first.'
        : scanFirst
          ? 'Scan this system first to chart its lanes.'
          : `Chart a course to ${place}, ${cost} away.`,
    rationale:
      objective.reason === 'CONTRACT'
        ? 'Delivering a contract pays out credits.'
        : 'Reaching new systems is how you find new elements.',
    utterance: plotted || routePlotted ? 'warp' : scanFirst ? 'scan' : `select ${place}`,
  };
}

/** A minigame is already on screen: the only move left there is resolving it. Saying "land" or "scan" would be refused. */
function minigameDraft(
  topic: string,
  specific: string,
  explicit: string,
  rationale: string
): Draft {
  return { topic, gentle: specific, specific, explicit, rationale, utterance: 'roll' };
}

function scanBodyDraft(
  objective: Extract<Objective, { kind: 'SCAN_BODY' }>,
  scene: AdviceScene
): Draft {
  if (scene.gamePhase === 'MINIGAME') {
    return minigameDraft(
      `scan-body:${objective.bodyId}`,
      'A minigame is under way.',
      'Roll the d100 to resolve the minigame.',
      'The d100 always resolves the minigame one way or the other.'
    );
  }
  const name = scene.names.body(objective.bodyId);
  const orbiting = scene.gamePhase === 'ORBITING_BODY';
  const hints =
    objective.newSymbols.length > 0
      ? `${name} shows signs of ${elementList(objective.newSymbols)}.`
      : `${name} has not been scanned yet.`;
  return {
    topic: `scan-body:${objective.bodyId}`,
    gentle: 'A world nearby may be hiding an element you have not found.',
    specific: hints,
    explicit: orbiting ? `Run the orbital scan of ${name}.` : `Fly to orbit ${name} and scan it.`,
    rationale: 'A scan shows what a world holds before you spend time landing.',
    utterance: orbiting ? 'scan' : `orbit ${name}`,
  };
}

function mineDraft(objective: Extract<Objective, { kind: 'MINE' }>, scene: AdviceScene): Draft {
  if (scene.gamePhase === 'MINIGAME') {
    return minigameDraft(
      `mine:${objective.bodyId}`,
      'The probe landing is under way.',
      'Roll the d100 to resolve the probe landing.',
      'A successful landing puts you on the surface, where you can mine.'
    );
  }
  const name = scene.names.body(objective.bodyId);
  // Orbiting an unscanned body: landing is refused until the scan is won, so
  // the scan — not the landing — is the runnable move (its hints stay hidden).
  if (scene.gamePhase === 'ORBITING_BODY' && !scene.bodyScanned) {
    return {
      topic: `mine:${objective.bodyId}`,
      gentle: 'There is still something worth mining on this world.',
      specific: `${name} may hold something new once you land.`,
      explicit: `Scan ${name} before landing.`,
      rationale: NEW_ELEMENTS,
      utterance: 'scan',
    };
  }
  const symbols = scene.bodyScanned ? objective.newSymbols : [];
  return {
    topic: `mine:${objective.bodyId}`,
    gentle: 'There is still something worth mining on this world.',
    specific:
      symbols.length > 0
        ? `${name} holds ${elementList(symbols)}, which you have not discovered yet.`
        : `${name} may hold something new once you land.`,
    ...surfaceMove(scene, name, symbols.at(0)),
    rationale: NEW_ELEMENTS,
  };
}

/** The move on a scanned body: wait out an extraction, mine the target, or land. */
function surfaceMove(
  scene: AdviceScene,
  name: string,
  target: string | undefined
): Pick<Draft, 'explicit' | 'utterance'> {
  const landed = scene.gamePhase === 'LANDED_MINING';
  // Already mining the target: re-selecting it passes no time and completes nothing,
  // so the move that finishes the cycle is waiting it out.
  if (landed && target !== undefined && scene.miningSymbol === target) {
    const left = scene.extractionSeconds;
    return {
      explicit: `Wait for the ${elementList([target])} extraction to finish${left === null ? '' : `, ${timeLeft(left)} left`}.`,
      utterance: left === null ? 'wait' : waitPhrase(left),
    };
  }
  if (landed) {
    return target === undefined
      ? { explicit: `Land on ${name}.`, utterance: undefined }
      : { explicit: `Mine ${target}.`, utterance: `mine ${target}` };
  }
  return { explicit: `Land on ${name}.`, utterance: 'land' };
}

function energyDraft(objective: Extract<Objective, { kind: 'WAIT_FOR_ENERGY' }>): Draft {
  const wait = `Your ship needs about ${Math.ceil(objective.needed)} EN first. That is roughly ${formatDuration(objective.seconds)} of recharging.`;
  return {
    topic: 'wait-for-energy',
    gentle: 'Your ship is low on energy for the next step.',
    specific: wait,
    explicit: `${wait} Give it a moment.`,
    rationale: 'Energy recharges over time, so waiting costs nothing.',
    utterance: waitPhrase(objective.seconds),
  };
}

/** Objective kinds a minigame does not pause: the jammer roll and the on-body steps it interrupts. */
const MINIGAME_UNPAUSED_KINDS: readonly Objective['kind'][] = [
  'EVADE_PIRATES',
  'MINE',
  'SCAN_BODY',
];

/** Objectives a frontier scan never outranks: deliver, flee, accept, arrive, recharge, end. */
const SCAN_YIELDING_KINDS: ReadonlySet<Objective['kind']> = new Set([
  'COMPLETE_CONTRACT',
  'EVADE_PIRATES',
  'ACKNOWLEDGE_PIRATE_LOSS',
  'ARRIVING',
  'WAIT_FOR_ENERGY',
  'END_GAME',
]);

/**
 * The scan-first draft: on an unscanned system, scan it; beside an unscanned frontier
 * on the chart, scan that. Only from screens a scan can run on, and only when the ship
 * can pay its Energy cost — there is no reason to travel first.
 */
function frontierScanDraft(scene: AdviceScene): Draft | null {
  const scannable =
    scene.gamePhase === 'STAR_SYSTEM_HUB' || scene.gamePhase === 'SPACEPORT_WELCOME';
  if (!scannable || !scene.scanAffordable) return null;
  if (!scene.systemScanned) {
    return {
      topic: 'scan-system',
      gentle: 'The lanes out of this system are still uncharted.',
      specific: 'Scanning this system will show where you can go next.',
      explicit: 'Scan this system.',
      rationale: 'Scanning reveals the lanes out of here.',
      utterance: 'scan',
    };
  }
  if (scene.frontierName !== null) {
    const name = scene.frontierName;
    return {
      topic: `scan-frontier:${name}`,
      gentle: 'An unscanned frontier system is on your chart.',
      specific: `${name} is unscanned — scanning it charts the systems beyond it.`,
      explicit: `Scan frontier ${name} to reveal the systems past it.`,
      rationale: 'Scanning a frontier reveals its neighbouring systems.',
      utterance: `scan frontier ${name}`,
    };
  }
  return null;
}

/** Advice that outranks the objective's own draft: a minigame roll, or a frontier scan. */
function preemptiveDraft(objective: Objective, scene: AdviceScene): Draft | null {
  // While a minigame is on screen every world objective is paused behind it; the
  // roll is the one move the chat can still make there.
  if (scene.gamePhase === 'MINIGAME' && !MINIGAME_UNPAUSED_KINDS.includes(objective.kind)) {
    return minigameDraft(
      'minigame-roll',
      'A minigame is under way.',
      'Roll the d100 to resolve the minigame.',
      'The d100 always resolves the minigame one way or the other.'
    );
  }
  return SCAN_YIELDING_KINDS.has(objective.kind) ? null : frontierScanDraft(scene);
}

/** The draft advice for an objective, or null when there is nothing to chase. */
export function draftFor(objective: Objective, scene: AdviceScene): Draft | null {
  const preemptive = preemptiveDraft(objective, scene);
  if (preemptive !== null) return preemptive;
  switch (objective.kind) {
    case 'TRAVEL_TO':
      return travelDraft(objective, scene);
    case 'SCAN_BODY':
      return scanBodyDraft(objective, scene);
    case 'MINE':
      return mineDraft(objective, scene);
    case 'WAIT_FOR_ENERGY':
      return energyDraft(objective);
    case 'SCAN_SYSTEM': {
      // A system scan runs from the hub/welcome screen only; from a surface or an
      // orbit the runnable first move is the one that brings the ship back there.
      const firstMove =
        scene.gamePhase === 'LANDED_MINING'
          ? { move: 'takeoff', step: 'Take off' }
          : scene.gamePhase === 'ORBITING_BODY'
            ? { move: 'back', step: 'Return to the hub' }
            : null;
      return {
        topic: 'scan-system',
        gentle: 'The lanes out of this system are still uncharted.',
        specific: 'Scanning this system will show where you can go next.',
        explicit:
          firstMove === null ? 'Scan this system.' : `${firstMove.step}, then scan this system.`,
        rationale: 'Scanning reveals the lanes out of here.',
        utterance: firstMove?.move ?? 'scan',
      };
    }
    case 'COMPLETE_CONTRACT':
      return {
        topic: 'complete-contract',
        gentle: 'You have something to hand in here.',
        specific: 'A contract you hold can be delivered at this port.',
        explicit: 'Open the Contracts tab and turn it in.',
        rationale: 'Delivering a contract pays out credits.',
      };
    case 'ARRIVING': {
      const text = `You are on your way to ${scene.names.node(objective.nodeId)}, ${formatDuration(Math.ceil(objective.secondsLeft))} left.`;
      return {
        topic: `arriving:${objective.nodeId}`,
        gentle: text,
        specific: text,
        explicit: text,
        rationale: 'Nothing else can be done until you arrive.',
        utterance: waitPhrase(objective.secondsLeft),
      };
    }
    case 'ACKNOWLEDGE_PIRATE_LOSS':
      return {
        topic: 'pirate-loss',
        gentle: 'Pirates took their toll.',
        specific: 'Accept the toll to resume your transit.',
        explicit: 'Accept the pirate toll and continue.',
        rationale: 'Your cargo already paid the toll; continuing resumes the flight.',
        utterance: 'continue',
      };
    case 'EVADE_PIRATES':
      return {
        topic: 'evade-pirates',
        gentle: 'Pirates are on you.',
        specific: 'Tune the jammer to the red signal, or roll the d100.',
        explicit: 'Tune the jammer to the red signal, or roll the d100.',
        rationale: 'Escaping keeps your cargo.',
        utterance: 'roll',
      };
    case 'EXPLORE_FREELY':
    case 'END_GAME':
      return null;
  }
}

/** The draft as a hint at `level`. Only the explicit level carries a phrase to say. */
export function hintAt(draft: Draft, level: HintLevel): CopilotHint {
  const hint: CopilotHint = {
    topic: draft.topic,
    level,
    text: draft[level],
    rationale: draft.rationale,
  };
  return level === 'explicit' && draft.utterance !== undefined
    ? { ...hint, suggestedUtterance: draft.utterance }
    : hint;
}
