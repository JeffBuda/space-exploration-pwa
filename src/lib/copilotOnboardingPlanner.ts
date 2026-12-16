/**
 * Read-only onboarding answers for the Ship Co-Pilot: who StarBot is, how to win, where
 * the ship is, and "how do I…" guidance tailored to the live screen and ship state.
 * Nothing here dispatches an engine action; every reply is immediate.
 */
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { CONFIRMATION_POLICY_TEXT } from './copilotConfirmationText';
import { formatWholeNumber } from './formatNumber';
import { planWhere } from './copilotInfoPlanner';
import { SPACEPORT_PHASES, phaseLabel, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { contractsHowToText } from './copilotContractPlanner';
import { routeSummaryOf } from './copilotRoutePlanner';
import type { CopilotCommand, CopilotPlan, HowToTopic, OnboardingCommand } from './copilotTypes';

const ONBOARDING_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'identity',
  'win',
  'location',
  'howto',
  'advice',
]);

/** True for the read-only onboarding questions, which skip the confirmation step. */
export function isOnboardingCommand(command: CopilotCommand): command is OnboardingCommand {
  return ONBOARDING_KINDS.has(command.kind);
}

const SPACEPORT_SCREENS = SPACEPORT_PHASES;
const HUB_SCREENS: ReadonlySet<GamePhase> = new Set(['STAR_SYSTEM_HUB', ...SPACEPORT_SCREENS]);
const WARP_SCREENS: ReadonlySet<GamePhase> = new Set(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']);

const IDENTITY_TEXT = `Beep. I'm StarBot, your ship's onboard computer. I'm a scripted helper, not a language model: fixed rules, no guessing. ${CONFIRMATION_POLICY_TEXT}`;

function winText(state: GameState): string {
  const found = state.discoveredElementIds.length;
  const remaining = Math.max(0, TOTAL_CODEX_ELEMENTS - found);
  const progress = `Codex progress: ${found} / ${TOTAL_CODEX_ELEMENTS} elements discovered.`;
  if (state.endlessMode) {
    return `You are already in Endless Mode. Keep exploring; every new element still counts.\n${progress}`;
  }
  if (remaining === 0) {
    return `Codex complete! Claim your victory, then continue in Endless Mode.\n${progress}`;
  }
  return `Win by discovering all ${TOTAL_CODEX_ELEMENTS} elements for the Periodic Table, ${remaining} to go. After that you can continue in Endless Mode.\n${progress}`;
}

function currentBodyName(state: GameState): string {
  const body = (state.universeBodies[state.currentLocationId] ?? []).find(
    (candidate) => candidate.id === state.selectedBodyId
  );
  return body?.name ?? systemNameOf(state, state.currentLocationId);
}

function hubNextStep(state: GameState): string {
  if (state.activeRoute.length > 0) {
    const first = routeSummaryOf(state).legs.at(0);
    return `Your route is plotted: say "warp" to fly the first hop (${formatWholeNumber(first?.energyCost ?? 0)} EN).`;
  }
  const others = state.revealedNodeIds
    .filter((id) => id !== state.currentLocationId)
    .map((id) => systemNameOf(state, id));
  if (others.length === 0) {
    return 'No other systems are charted yet. Say "scan" to chart the lanes around you.';
  }
  return `Pick a destination: say "select ${others[0]}" (charted: ${others.slice(0, 4).join(', ')}).`;
}

/** One next-step hint per screen; the record is exhaustive, so every phase has an answer. */
const NEXT_STEP: Record<GamePhase, (state: GameState) => string> = {
  INSTALL_GATE: () => 'Try saying: "start" to finish the install and start your run.',
  STAR_SYSTEM_HUB: hubNextStep,
  SPACEPORT_WELCOME: () =>
    'You are docked at a spaceport. Say "market" to trade, "orbit <body>" to visit a body here, or "warp" to leave for the next system.',
  SPACEPORT_MARKET: () =>
    'You are at the market. Say "buy 3 <element>" or "sell 3 <element>", then confirm.',
  SPACEPORT_JOB_BOARD: () =>
    'Jobs are listed here. Say "list contracts", "accept contract 1", or "show my contracts".',
  SPACEPORT_BANK: () =>
    'You are at the spaceport bank. Say "loans" to see what you owe, "take loan 1" to borrow, or "payoff loan 1" to settle a loan early.',
  IN_TRANSIT: () => 'You are in transit. Say "where am i" for the ETA.',
  ORBITING_BODY: (state) =>
    `You are orbiting ${currentBodyName(state)}. Say "scan" to speed up the orbital scan, then "land" once it is complete.`,
  LANDED_MINING: () =>
    'You are on the surface. Say "mine <element>", for example "mine Fe", or "takeoff" to leave.',
  MINIGAME: (state) =>
    state.minigames.pendingResult
      ? 'The minigame finished and its result is held. Say "acknowledge result" to settle it.'
      : 'A minigame is on screen. Play it, say "roll" to take the d100 instead, or "abort" to give it up.',
  PIRATE_LOSS: () =>
    'Pirates took their toll. Try saying: "continue" to accept the toll and resume.',
  END_GAME: (state) =>
    state.endGameOutcome?.outcome === 'BANKRUPTCY'
      ? 'This run ended in bankruptcy. Say "new run" to erase it and start again.'
      : 'Codex complete! Say "continue endless" to keep playing this sector in Endless Mode, or "new run" for a fresh one.',
};

function nextStepText(state: GameState): string {
  return NEXT_STEP[state.gamePhase](state);
}

function scanText(state: GameState): string {
  if (state.gamePhase === 'ORBITING_BODY') {
    return 'Say "scan" to speed up the orbital scan. Once it finishes, say "land".';
  }
  if (HUB_SCREENS.has(state.gamePhase)) {
    return 'Say "scan" to scan this system and chart its lanes and bodies.';
  }
  return 'Scanning happens in a star system (say "scan") or while orbiting a body (say "orbit <body>" first).';
}

function mineText(state: GameState): string {
  if (state.gamePhase === 'LANDED_MINING') {
    const body = (state.universeBodies[state.currentLocationId] ?? []).find(
      (candidate) => candidate.id === state.selectedBodyId
    );
    const elements = body?.minableElements.join(', ') ?? 'none';
    return `Say "mine <element>", for example "mine Fe". Minable here: ${elements}.`;
  }
  return 'Mining happens on the surface: orbit a body, say "scan", then "land" on a safe body and "mine <element>".';
}

function tradeText(state: GameState): string {
  if (SPACEPORT_SCREENS.has(state.gamePhase)) {
    return 'Say "market" to open the market, then "buy 3 <element>" or "sell 3 <element>". Each trade asks you to confirm.';
  }
  return 'Trading happens at a spaceport. Say "warp" to head to one, then "port" once you are there.';
}

function routeText(state: GameState): string {
  if (HUB_SCREENS.has(state.gamePhase)) {
    return `Say "select <system>" to plot a route. "undo" removes the last stop and "save route" stores it. You have ${formatWholeNumber(state.currentEnergy)} EN.`;
  }
  return `Route planning is locked on the ${phaseLabel(state)} screen.`;
}

function warpText(state: GameState): string {
  if (!WARP_SCREENS.has(state.gamePhase)) {
    return `Warp starts from a star system or spaceport. You are on the ${phaseLabel(state)} screen.`;
  }
  if (state.activeRoute.length === 0) {
    return 'No route yet. Say "select <system>" first, then "warp" to fly the first hop.';
  }
  return `Say "warp" to fly the first hop of your route (${formatWholeNumber(routeSummaryOf(state).legs[0]?.energyCost ?? 0)} EN).`;
}

const TOPIC_TEXT: Record<Exclude<HowToTopic, 'next'>, (state: GameState) => string> = {
  contracts: contractsHowToText,
  scan: scanText,
  mine: mineText,
  trade: tradeText,
  route: routeText,
  warp: warpText,
};

/** The screen-by-screen next step, for when no advisor can read the game any deeper. */
export function screenNextStepText(state: GameState): string {
  return `You are on the ${phaseLabel(state)} screen. ${nextStepText(state)}`;
}

function howToText(state: GameState, topic: HowToTopic): string {
  if (topic === 'next') return screenNextStepText(state);
  return TOPIC_TEXT[topic](state);
}

/** Resolve one onboarding question against `state`. Read-only: no engine actions. */
export function planOnboardingCommand(command: OnboardingCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'identity':
      return readOnlyPlan('Introduce StarBot', { text: IDENTITY_TEXT });
    case 'win':
      return readOnlyPlan('Explain the win condition', { text: winText(state) });
    case 'location':
      return planWhere(state);
    case 'howto':
      return readOnlyPlan(`Guide the next step (${command.topic})`, {
        text: howToText(state, command.topic),
      });
    case 'advice':
      return readOnlyPlan('Suggest the next step', { text: screenNextStepText(state) });
  }
}
