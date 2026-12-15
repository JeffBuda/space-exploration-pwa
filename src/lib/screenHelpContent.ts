import type { GamePhase, EndGameOutcomeKind } from '@/engine/gameStateMachine.types';
import {
  AMBUSH_MINIGAME,
  LANDING_MINIGAME,
  SCAN_MINIGAME,
  type MinigameKind,
} from '@/engine/minigames/minigame.types';

/**
 * Player-facing help copy for the HUD `Help` pill, keyed by what the player is
 * looking at. This module is the single place to edit screen-help wording: the
 * modal only renders the resolved entry. Copy rules (enforced by the unit
 * test): under 90 words per entry, no internal state or component names, and
 * the body never repeats the screen title (the modal header already shows it).
 */
export type ScreenHelpId =
  | 'install-gate'
  | 'spaceport-welcome'
  | 'star-system-hub'
  | 'spaceport-market'
  | 'job-board'
  | 'in-transit'
  | 'orbiting-body'
  | 'landing-approach'
  | 'surface-mining'
  | 'pirate-ambush'
  | 'breach-report'
  | 'unsafe-recovery'
  | 'codex-victory'
  | 'fallback';

export interface ScreenHelpContent {
  readonly id: ScreenHelpId;
  /** Fallback modal header when the shell has no screen title of its own. */
  readonly title: string;
  /** "What this screen is": one concise statement of the current situation. */
  readonly summary: string;
  /** "Where you can go next": the available decisions and destinations. */
  readonly nextSteps: readonly string[];
}

/** The facts the resolver needs; the app layer reads them off the game state. */
export interface ScreenHelpContext {
  readonly phase: GamePhase;
  readonly endGameOutcome?: EndGameOutcomeKind | null;
  readonly minigameKind?: MinigameKind | null;
}

export const SCREEN_HELP_CONTENT: Readonly<Record<ScreenHelpId, ScreenHelpContent>> = {
  'install-gate': {
    id: 'install-gate',
    title: 'Home Screen Setup',
    summary:
      'Welcome aboard! This screen helps you save the game to your iPhone Home Screen so your progress and discoveries stay safe in their own app space.',
    nextSteps: [
      "Start Your Voyage: Once you open the game from your Home Screen icon, you'll head straight into your starting port or pick up right where you left off.",
      "Stay Here for Now: If you haven't added it to your Home Screen yet, you can check the quick steps right here and come back whenever you're ready.",
    ],
  },
  'spaceport-welcome': {
    id: 'spaceport-welcome',
    title: 'Spaceport Arrival',
    summary:
      "You're docked at a bustling spaceport! Your ship's solar arrays recharge here while you plan your next move or check out local trade and jobs.",
    nextSteps: [
      'Visit the Market: Buy and sell Periodic Table elements to earn Credits.',
      'Check the Job Board: Pick up delivery or resource contracts for extra rewards.',
      'Undock to the Star System: Head out into local orbit to explore nearby planets and moons.',
      'Engage Warp: If you already have a route plotted and enough Energy, launch straight toward the next star.',
    ],
  },
  'star-system-hub': {
    id: 'star-system-hub',
    title: 'Star System',
    summary:
      "You're orbiting a star system of planets and moons with pre-scan resource clues. Solar arrays recharge Energy while you choose what to inspect or where to fly next.",
    nextSteps: [
      'Orbit a Body: Tap a planet or moon to move closer and run a surface scan.',
      'Dock at the Spaceport: Trade elements or take contracts, if this system has a port.',
      'Continue Your Route: Launch onward if hops are plotted and Energy allows.',
      'Plot a Course: Open the Map tab below to chart new lanes or plan your next jump.',
    ],
  },
  'spaceport-market': {
    id: 'spaceport-market',
    title: 'Spaceport Market',
    summary:
      "You're browsing the local port exchange to buy and sell Periodic Table elements at current port prices while your ship's solar arrays recharge.",
    nextSteps: [
      'Buy or Sell Elements: Trade cargo for Credits to fund travel or build up your element collection.',
      'Return to Spaceport Arrival: Step back to the main port hub to check jobs, undock, or launch a route.',
      'Open Bottom Drawer Tabs: Check your Cargo hold, Codex progress, Log, or settings anytime.',
    ],
  },
  'job-board': {
    id: 'job-board',
    title: 'Job Board',
    summary:
      "You're checking the local dispatch board for passenger runs and Periodic Table element deliveries to discovered star systems while your solar arrays recharge.",
    nextSteps: [
      'Inspect or Accept a Contract: Tap a listing to review its payout, deposit, and deadline, then claim one of your 4 active slots.',
      'Complete a Delivery: Turn in finished runs or orders at their destination port to claim reward and deposit.',
      'Return to Spaceport Arrival: Head back to the main port hub to visit the market, undock, or launch your route.',
    ],
  },
  'in-transit': {
    id: 'in-transit',
    title: 'Star Travel',
    summary:
      "You're in warp transit between star systems, watching your jump timer count down toward your next stop.",
    nextSteps: [
      'Speed Up Your Jump: Tap the thruster boost button rapidly to accelerate your countdown, or wait while progress continues even when the app is closed.',
      "Arrive at Your Destination: When the timer reaches zero, you'll drop into the next star system (or straight into its Spaceport if it has one).",
      'Survive a Pirate Ambush: Raiders may occasionally intercept you mid-jump — tapping fast lets you evade them with your cargo intact.',
    ],
  },
  'orbiting-body': {
    id: 'orbiting-body',
    title: 'Orbiting Body',
    summary:
      "You're in high orbit around a planet or moon, checking its orbital clues before a scan — or reviewing its safety rating and Periodic Table elements once scanned.",
    nextSteps: [
      'Scan the Surface: Run an orbital scan (or tap rapidly to speed it up) to reveal whether the surface is Safe or Unsafe and which elements can be mined.',
      'Approach Landing: Once scanned, begin your descent toward the surface.',
      'Return to the Star System: Pull back to system orbit to inspect other bodies or plot a new jump.',
    ],
  },
  'landing-approach': {
    id: 'landing-approach',
    title: 'Landing Approach',
    summary:
      "You're descending toward the surface — piloting your probe onto a flat pad, or letting your ship's auto-landing roll settle the outcome.",
    nextSteps: [
      'Land Safely to Start Mining: Touch down gently on a flat pad (or accept a passing auto-landing roll) to reach the surface and begin extracting elements.',
      'Watch Out for Hazards: Crashing, missing the flat pad, or descending onto an Unsafe world costs Energy and returns you to orbit.',
      'Abort Descent: Break off your approach and return to the star system hub before touchdown.',
    ],
  },
  'surface-mining': {
    id: 'surface-mining',
    title: 'Surface Mining',
    summary:
      "You're landed on a safe surface extracting Periodic Table elements. Your solar arrays are stowed while mining, so Energy pauses until you take off again.",
    nextSteps: [
      'Pick an Element to Mine: Choose any element available on this world — mining continues automatically even while the app is closed.',
      'Speed Up Extraction: Tap rapidly to accelerate the active extraction cycle and collect units faster.',
      'Take Off: Launch back into orbit to resume solar Energy recharge and continue your voyage.',
    ],
  },
  'pirate-ambush': {
    id: 'pirate-ambush',
    title: 'Pirate Ambush',
    summary:
      'Raiders have intercepted your ship mid-jump! You have a short window to outmaneuver them before they breach your hold.',
    nextSteps: [
      'Pulse Thrusters to Evade: Tap rapidly before the countdown runs out to escape cleanly with all of your cargo intact.',
      'Survive a Breach: If the timer expires before you break free, raiders will board your ship and send you to a breach report.',
    ],
  },
  'breach-report': {
    id: 'breach-report',
    title: 'Breach Report',
    summary:
      'Pirates overwhelmed your thrusters during your jump and forced their way aboard. This report shows what was taken or damaged in the encounter.',
    nextSteps: [
      'Review Your Losses: Check which Periodic Table elements were stolen from your hold — or see the minor thruster energy drain if your hold was empty.',
      'Continue Transit: Acknowledge the report to get back underway toward your destination system.',
    ],
  },
  'unsafe-recovery': {
    id: 'unsafe-recovery',
    title: 'Unsafe Recovery',
    summary:
      'Your ship took critical damage during a hazardous landing attempt, wiping your current cargo hold — though your Credits and Codex discoveries are safe.',
    nextSteps: [
      'Accept Tow to Spaceport: Request emergency recovery back to your last visited Spaceport so you can recharge and regroup.',
    ],
  },
  'codex-victory': {
    id: 'codex-victory',
    title: 'Codex Victory',
    summary:
      "Congratulations, Captain! You've discovered all 118 elements of the Periodic Table and completed your primary expedition Codex.",
    nextSteps: [
      'Continue in Endless Play Mode: Return to Sol with your discoveries and Prestige stats intact to keep exploring the galaxy freely.',
      'Start a New Run: Reset your ship, Credits, and Codex to chart a brand-new universe from scratch.',
    ],
  },
  fallback: {
    id: 'fallback',
    title: 'Help',
    summary:
      'Your ship is underway and its solar arrays are recharging Energy while you explore. The tabs below hold your map, cargo, missions, messages, and game tools.',
    nextSteps: [
      'Open the Map Tab: Chart a course to a nearby star when you have enough Energy for the jump.',
      'Check Missions and Comms: Open a tab below to review contracts, new messages, and StarBot suggestions.',
      'Keep Exploring: Orbit, scan, and mine new worlds to grow your Periodic Table collection.',
    ],
  },
};

function minigameHelpId(kind: MinigameKind | null | undefined): ScreenHelpId {
  if (kind === AMBUSH_MINIGAME) return 'pirate-ambush';
  if (kind === LANDING_MINIGAME) return 'landing-approach';
  if (kind === SCAN_MINIGAME) return 'orbiting-body';
  return 'fallback';
}

/** The help entry for the current situation; unmapped situations get the fallback. */
export function resolveScreenHelp(context: ScreenHelpContext): ScreenHelpContent {
  let id: ScreenHelpId;
  switch (context.phase) {
    case 'INSTALL_GATE':
      id = 'install-gate';
      break;
    case 'SPACEPORT_WELCOME':
      id = 'spaceport-welcome';
      break;
    case 'STAR_SYSTEM_HUB':
      id = 'star-system-hub';
      break;
    case 'SPACEPORT_MARKET':
      id = 'spaceport-market';
      break;
    case 'SPACEPORT_JOB_BOARD':
      id = 'job-board';
      break;
    case 'IN_TRANSIT':
      id = 'in-transit';
      break;
    case 'ORBITING_BODY':
      id = 'orbiting-body';
      break;
    case 'MINIGAME':
      id = minigameHelpId(context.minigameKind);
      break;
    case 'LANDED_MINING':
      id = 'surface-mining';
      break;
    case 'PIRATE_LOSS':
      id = 'breach-report';
      break;
    case 'END_GAME':
      id = context.endGameOutcome === 'CODEX_VICTORY' ? 'codex-victory' : 'fallback';
      break;
  }
  return SCREEN_HELP_CONTENT[id];
}
