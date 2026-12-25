/** Player-facing words for an objective, at each hint level. Data in, text out: nothing is dispatched. */
import { formatDuration } from '@/playkit/formatters';
import type { Objective } from '@/playkit/autopilot/objective';
import type { CopilotHint, HintLevel } from '@/lib/copilotTypes';
import { elementList, sellDraft, travelDraft, type AdviceScene, type Draft } from './travelAdvice';

export type { AdviceScene } from './travelAdvice';

const NEW_ELEMENTS = 'Each new element fills your Codex, which is how you win.';

/** The phrase that runs a timer to its end: the wait command takes whole seconds. */
function waitPhrase(seconds: number): string {
  const whole = Math.max(1, Math.ceil(seconds));
  return `wait ${whole} ${whole === 1 ? 'second' : 'seconds'}`;
}

function timeLeft(seconds: number): string {
  return formatDuration(Math.max(1, Math.ceil(seconds)));
}

/**
 * A minigame is already on screen: the only move left there is resolving it, by a roll or by
 * claiming a result that has finished. Saying "land" or "scan" would be refused.
 */
function minigameDraft(
  scene: AdviceScene,
  topic: string,
  specific: string,
  explicit: string,
  rationale: string
): Draft {
  if (scene.resultHeld) {
    return {
      topic: 'minigame-result',
      gentle: 'A minigame has finished.',
      specific: 'Its result is waiting for you to claim it.',
      explicit: 'Claim the result: say "acknowledge result".',
      rationale: 'Nothing moves on until the finished result is claimed.',
      utterance: 'acknowledge result',
    };
  }
  return { topic, gentle: specific, specific, explicit, rationale, utterance: 'roll' };
}

function scanBodyDraft(
  objective: Extract<Objective, { kind: 'SCAN_BODY' }>,
  scene: AdviceScene
): Draft {
  if (scene.gamePhase === 'MINIGAME') {
    return minigameDraft(
      scene,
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
  const topic = `scan-body:${objective.bodyId}`;
  const gentle = 'A world nearby may be hiding an element you have not found.';
  const rationale = 'A scan shows what a world holds before you spend time landing.';
  // From the surface or another body's orbit the scan cannot run yet: the move
  // that gets the ship back to the hub is the runnable first step.
  if (scene.gamePhase === 'LANDED_MINING') {
    return {
      topic,
      gentle,
      specific: hints,
      explicit: `Take off first — then scan ${name}.`,
      rationale,
      utterance: 'takeoff',
    };
  }
  if (orbiting && scene.selectedBodyId !== objective.bodyId) {
    return {
      topic,
      gentle,
      specific: hints,
      explicit: `Return to the system hub first — then scan ${name}.`,
      rationale,
      utterance: 'back',
    };
  }
  return {
    topic,
    gentle,
    specific: hints,
    explicit: orbiting ? `Run the orbital scan of ${name}.` : `Fly to orbit ${name} and scan it.`,
    rationale: 'A scan shows what a world holds before you spend time landing.',
    utterance: orbiting ? 'scan' : `orbit ${name}`,
  };
}

function mineDraft(objective: Extract<Objective, { kind: 'MINE' }>, scene: AdviceScene): Draft {
  if (scene.gamePhase === 'MINIGAME') {
    return minigameDraft(
      scene,
      `mine:${objective.bodyId}`,
      'The probe landing is under way.',
      'Roll the d100 to resolve the probe landing.',
      'A successful landing puts you on the surface, where you can mine.'
    );
  }
  const name = scene.names.body(objective.bodyId);
  // On the surface or in orbit of a different body, the runnable first move is
  // the one that brings the ship back toward this body.
  if (scene.gamePhase === 'LANDED_MINING' && scene.selectedBodyId !== objective.bodyId) {
    return {
      topic: `mine:${objective.bodyId}`,
      gentle: 'There is still something worth mining on this world.',
      specific: `${name} may hold something new once you land.`,
      explicit: `Take off first — then fly to ${name}.`,
      rationale: NEW_ELEMENTS,
      utterance: 'takeoff',
    };
  }
  if (scene.gamePhase === 'ORBITING_BODY' && scene.selectedBodyId !== objective.bodyId) {
    return {
      topic: `mine:${objective.bodyId}`,
      gentle: 'There is still something worth mining on this world.',
      specific: `${name} may hold something new once you land.`,
      explicit: `Return to the system hub first — then fly to ${name}.`,
      rationale: NEW_ELEMENTS,
      utterance: 'back',
    };
  }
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
  'SELL_CARGO',
  'TAKE_LOAN',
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
      scene,
      'minigame-roll',
      'A minigame is under way.',
      'Roll the d100 to resolve the minigame.',
      'The d100 always resolves the minigame one way or the other.'
    );
  }
  if (objective.kind === 'TRAVEL_TO' && objective.reason === 'FINANCE') return null;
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
    case 'SELL_CARGO':
      return sellDraft(objective, scene);
    case 'TAKE_LOAN':
      return {
        topic: 'take-loan',
        gentle: 'Credits are running low here.',
        specific: 'The port bank lends Credits on fixed terms, billed hourly.',
        explicit: 'Open the bank and take a loan, or say "loans" to see the offers.',
        rationale: 'Borrowed credits cover the hourly bills while you earn more.',
        utterance: 'loans',
      };
    case 'COMPLETE_CONTRACT':
      return {
        topic: 'complete-contract',
        gentle: 'You have something to hand in here.',
        specific: 'A contract you hold can be delivered at this port.',
        explicit: 'Open the Missions tab, then Next, and press Complete Delivery.',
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
