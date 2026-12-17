import type { GamePhase, EndGameOutcomeKind } from '@/engine/gameStateMachine.types';
import {
  AMBUSH_MINIGAME,
  LANDING_MINIGAME,
  SCAN_MINIGAME,
  type MinigameKind,
} from '@/engine/minigames/minigame.types';
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import { lookup } from './records';
import type { ShellTabId } from './shellTabs';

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
  | 'spaceport-bank'
  | 'in-transit'
  | 'orbiting-body'
  | 'landing-approach'
  | 'surface-mining'
  | 'pirate-ambush'
  | 'breach-report'
  | 'unsafe-recovery'
  | 'codex-victory'
  | 'tab-map'
  | 'tab-hold'
  | 'tab-missions'
  | 'tab-comms'
  | 'tab-game'
  | 'fallback';

export interface ScreenHelpContent {
  readonly id: ScreenHelpId;
  /** Fallback modal header when the shell has no screen title of its own. */
  readonly title: string;
  /** "What this screen is": one concise statement of the current situation. */
  readonly summary: string;
  /** "Where you can go next": the available decisions and destinations. */
  readonly nextSteps: readonly string[];
  /** Lists every StarBot command example below the summary (the Comms tab). */
  readonly commandExamples?: boolean;
}

/** The facts the resolver needs; the app layer reads them off the game state. */
export interface ScreenHelpContext {
  readonly phase: GamePhase;
  readonly endGameOutcome?: EndGameOutcomeKind | null;
  readonly minigameKind?: MinigameKind | null;
  /**
   * The phone tab currently expanded in the bottom drawer, or `null`/omitted
   * when the drawer is collapsed. An expanded tab overrides the screen entry:
   * the player is looking at the tab, so the help describes the tab.
   */
  readonly expandedTab?: ShellTabId | null;
}

function screenHelpEntry(
  id: ScreenHelpId,
  title: string,
  summary: string,
  nextSteps: readonly string[]
): ScreenHelpContent {
  return { id, title, summary, nextSteps };
}

const INSTALL_GATE_HELP = screenHelpEntry(
  'install-gate',
  'Home Screen Setup',
  'Welcome aboard! This screen helps you save the game to your iPhone Home Screen so your progress and discoveries stay safe in their own app space.',
  [
    "Start Your Voyage: Once you open the game from your Home Screen icon, you'll head straight into your starting port or pick up right where you left off.",
    "Stay Here for Now: If you haven't added it to your Home Screen yet, you can check the quick steps right here and come back whenever you're ready.",
  ]
);

const SPACEPORT_WELCOME_HELP = screenHelpEntry(
  'spaceport-welcome',
  'Spaceport Arrival',
  "You're docked at a spaceport! Recharge here while you plan trade, jobs, loans, or your next jump.",
  [
    'Visit the Market: Buy and sell Periodic Table elements to earn Credits.',
    'Check the Job Board: Pick up contracts for extra rewards.',
    'Visit the Bank: Borrow Credits on fixed terms with hourly payments.',
    'Undock to the Star System: Head out into local orbit to explore nearby planets and moons.',
    'Engage Warp: If you already have a route plotted and enough Energy, launch straight toward the next star.',
  ]
);

const STAR_SYSTEM_HUB_HELP = screenHelpEntry(
  'star-system-hub',
  'Star System',
  "You're orbiting a star system of planets and moons with pre-scan resource clues. Solar arrays recharge Energy while you choose what to inspect or where to fly next.",
  [
    'Orbit a Body: Tap a planet or moon to move closer and run a surface scan.',
    'Dock at the Spaceport: Trade elements or take contracts, if this system has a port.',
    'Continue Your Route: Launch onward if hops are plotted and Energy allows.',
    'Plot a Course: Open the Nav tab below to chart new lanes or plan your next jump.',
  ]
);

const SPACEPORT_MARKET_HELP = screenHelpEntry(
  'spaceport-market',
  'Spaceport Market',
  "You're browsing the local port exchange to buy and sell Periodic Table elements at current port prices while your ship's solar arrays recharge.",
  [
    'Buy or Sell Elements: Trade cargo for Credits to fund travel or build up your element collection.',
    'Return to Spaceport Arrival: Step back to the main port hub to check jobs, undock, or launch a route.',
    'Open Bottom Drawer Tabs: Check your Cargo hold, Codex progress, Log, or settings anytime.',
  ]
);

const JOB_BOARD_HELP = screenHelpEntry(
  'job-board',
  'Job Board',
  "You're checking the local dispatch board for passenger runs and Periodic Table element deliveries to discovered star systems while your solar arrays recharge.",
  [
    'Inspect or Accept a Contract: Tap a listing to review its payout, deposit, and deadline, then claim one of your 4 active slots.',
    'Complete a Delivery: Turn in finished runs or orders at their destination port to claim reward and deposit.',
    'Return to Spaceport Arrival: Head back to the main port hub to visit the market, undock, or launch your route.',
  ]
);

const SPACEPORT_BANK_HELP = screenHelpEntry(
  'spaceport-bank',
  'Spaceport Bank',
  "You're at the port bank, where this spaceport lends Credits on fixed terms. Loans bill hourly until settled; accrued interest is always owed.",
  [
    `Take a Loan: Hold up to ${String(MAX_ACTIVE_LOANS)} loans. Confirm the terms; payments bill hourly, the first within two hours.`,
    'Pay Early: In the Game tab below, tap Pay Balance and confirm to settle a loan today and waive future interest.',
    'Return to Spaceport Arrival: Head back to the main port hub to visit the market, undock, or launch your route.',
  ]
);

const IN_TRANSIT_HELP = screenHelpEntry(
  'in-transit',
  'Star Travel',
  "You're in warp transit between star systems, watching your jump timer count down toward your next stop.",
  [
    'Speed Up Your Jump: Tap the thruster boost button rapidly to accelerate your countdown, or wait while progress continues even when the app is closed.',
    "Arrive at Your Destination: When the timer reaches zero, you'll drop into the next star system (or straight into its Spaceport if it has one).",
    'Survive a Pirate Ambush: Raiders may occasionally intercept you mid-jump — tapping fast lets you evade them with your cargo intact.',
  ]
);

const ORBITING_BODY_HELP = screenHelpEntry(
  'orbiting-body',
  'Orbiting Body',
  "You're in high orbit around a planet or moon, checking its orbital clues before a scan — or reviewing its safety rating and Periodic Table elements once scanned.",
  [
    'Scan the Surface: Run an orbital scan (or tap rapidly to speed it up) to reveal whether the surface is Safe or Unsafe and which elements can be mined.',
    'Approach Landing: Once scanned, begin your descent toward the surface.',
    'Return to the Star System: Pull back to system orbit to inspect other bodies or plot a new jump.',
  ]
);

const LANDING_APPROACH_HELP = screenHelpEntry(
  'landing-approach',
  'Landing Approach',
  "You're descending toward the surface — piloting your probe onto a flat pad, or letting your ship's auto-landing roll settle the outcome.",
  [
    'Land Safely to Start Mining: Touch down gently on a flat pad (or accept a passing auto-landing roll) to reach the surface and begin extracting elements.',
    'Watch Out for Hazards: Crashing, missing the flat pad, or descending onto an Unsafe world costs Energy and returns you to orbit.',
    'Abort Descent: Break off your approach and return to the star system hub before touchdown.',
  ]
);

const SURFACE_MINING_HELP = screenHelpEntry(
  'surface-mining',
  'Surface Mining',
  "You're landed on a safe surface extracting Periodic Table elements. Your solar arrays are stowed while mining, so Energy pauses until you take off again.",
  [
    'Pick an Element to Mine: Choose any element available on this world — mining continues automatically even while the app is closed.',
    'Speed Up Extraction: Tap rapidly to accelerate the active extraction cycle and collect units faster.',
    'Take Off: Launch back into orbit to resume solar Energy recharge and continue your voyage.',
  ]
);

const PIRATE_AMBUSH_HELP = screenHelpEntry(
  'pirate-ambush',
  'Pirate Ambush',
  'Raiders have intercepted your ship mid-jump! You have a short window to outmaneuver them before they breach your hold.',
  [
    'Pulse Thrusters to Evade: Tap rapidly before the countdown runs out to escape cleanly with all of your cargo intact.',
    'Survive a Breach: If the timer expires before you break free, raiders will board your ship and send you to a breach report.',
  ]
);

const BREACH_REPORT_HELP = screenHelpEntry(
  'breach-report',
  'Breach Report',
  'Pirates overwhelmed your thrusters during your jump and forced their way aboard. This report shows what was taken or damaged in the encounter.',
  [
    'Review Your Losses: Check which Periodic Table elements were stolen from your hold — or see the minor thruster energy drain if your hold was empty.',
    'Continue Transit: Acknowledge the report to get back underway toward your destination system.',
  ]
);

const UNSAFE_RECOVERY_HELP = screenHelpEntry(
  'unsafe-recovery',
  'Unsafe Recovery',
  'Your ship took critical damage during a hazardous landing attempt, wiping your current cargo hold — though your Credits and Codex discoveries are safe.',
  [
    'Accept Tow to Spaceport: Request emergency recovery back to your last visited Spaceport so you can recharge and regroup.',
  ]
);

const CODEX_VICTORY_HELP = screenHelpEntry(
  'codex-victory',
  'Codex Victory',
  "Congratulations, Captain! You've discovered all 118 elements of the Periodic Table and completed your primary expedition Codex.",
  [
    'Continue in Endless Play Mode: Return to Sol with your discoveries and Prestige stats intact to keep exploring the galaxy freely.',
    'Start a New Run: Reset your ship, Credits, and Codex to chart a brand-new universe from scratch.',
  ]
);

const TAB_MAP_HELP = screenHelpEntry(
  'tab-map',
  'Map',
  'An interactive chart of known star systems, routes, and local details, with controls to inspect nodes, plan hops, and launch travel.',
  [
    'Inspect & Toggle Info: Switch info views to check planets, Codex clues, risk, or port availability before committing to a hop.',
    'Build & Set Course: Add or adjust hops along a route, check the Energy cost and travel time, then set your course.',
    'Begin Transit: Launch along your plotted route when you are within your Energy budget.',
  ]
);

const TAB_HOLD_HELP = screenHelpEntry(
  'tab-hold',
  'Hold',
  "A view of what you're carrying — your collected Periodic Table elements and any active contract items or deliveries aboard.",
  [
    'Review Cargo: Check which elements and quantities are aboard for trading at spaceports or fulfilling element orders.',
    'Track Active Contracts: See active passenger or delivery contracts, destinations, deadlines, and progress.',
  ]
);

const TAB_MISSIONS_HELP = screenHelpEntry(
  'tab-missions',
  'Missions',
  'Your active and available contracts alongside your achievement progression ladder.',
  [
    'Manage Contracts: Review objectives, destinations, payouts or deposits, and remaining time, or complete eligible deliveries at their destination.',
    'Track Achievements: Follow unlocked and upcoming milestones, from scanning, landing, and mining your first element up to full 118-element Codex mastery.',
  ]
);

const TAB_COMMS_HELP: ScreenHelpContent = {
  ...screenHelpEntry(
    'tab-comms',
    'Comms',
    'Your ship communications hub: StarBot, your text and command assistant, the chronological Log of past events, and your Financials.',
    [
      'Chat with StarBot: Ask questions, check your status or where you are, or issue commands — actions that change things ask for confirmation first.',
      'Read the Log: Review jumps, scans, landings, trades, discoveries, and alerts to trace what happened and when.',
      'Check Financials: See your assets, liabilities, and net worth, plus the bills due in the next hour.',
    ]
  ),
  commandExamples: true,
};

const TAB_GAME_HELP = screenHelpEntry(
  'tab-game',
  'Game',
  'Session controls relocated from the top-right HUD overflow menu, covering saves, run management, and app preferences.',
  [
    'Save, Load & Run Controls: Export or import progress or load a save as applicable, or start a fresh run for a clean slate.',
    'Bank Loans: Each loan shows its principal left and accrued interest. Tap Pay Balance, check the payoff and the cash it leaves, then confirm to settle early.',
    'Preferences & Maintenance: Adjust hint and help settings, force a UI update, or check install utilities without disrupting your active screen.',
  ]
);

const FALLBACK_HELP = screenHelpEntry(
  'fallback',
  'Help',
  'Your ship is underway and its solar arrays are recharging Energy while you explore. The tabs below hold your map, cargo, missions, messages, and game tools.',
  [
    'Open the Map Tab: Chart a course to a nearby star when you have enough Energy for the jump.',
    'Check Missions and Comms: Open a tab below to review contracts, new messages, and StarBot suggestions.',
    'Keep Exploring: Orbit, scan, and mine new worlds to grow your Periodic Table collection.',
  ]
);

export const SCREEN_HELP_CONTENT: Readonly<Record<ScreenHelpId, ScreenHelpContent>> = {
  'install-gate': INSTALL_GATE_HELP,
  'spaceport-welcome': SPACEPORT_WELCOME_HELP,
  'star-system-hub': STAR_SYSTEM_HUB_HELP,
  'spaceport-market': SPACEPORT_MARKET_HELP,
  'job-board': JOB_BOARD_HELP,
  'spaceport-bank': SPACEPORT_BANK_HELP,
  'in-transit': IN_TRANSIT_HELP,
  'orbiting-body': ORBITING_BODY_HELP,
  'landing-approach': LANDING_APPROACH_HELP,
  'surface-mining': SURFACE_MINING_HELP,
  'pirate-ambush': PIRATE_AMBUSH_HELP,
  'breach-report': BREACH_REPORT_HELP,
  'unsafe-recovery': UNSAFE_RECOVERY_HELP,
  'codex-victory': CODEX_VICTORY_HELP,
  'tab-map': TAB_MAP_HELP,
  'tab-hold': TAB_HOLD_HELP,
  'tab-missions': TAB_MISSIONS_HELP,
  'tab-comms': TAB_COMMS_HELP,
  'tab-game': TAB_GAME_HELP,
  fallback: FALLBACK_HELP,
};

/** Help for each bottom-drawer phone tab, shown while that tab is expanded. */
export const TAB_HELP_CONTENT: Readonly<Record<ShellTabId, ScreenHelpContent>> = {
  nav: TAB_MAP_HELP,
  hold: TAB_HOLD_HELP,
  missions: TAB_MISSIONS_HELP,
  comms: TAB_COMMS_HELP,
  game: TAB_GAME_HELP,
};

/** The help entry for an expanded drawer tab. */
export function resolveTabHelp(tab: ShellTabId): ScreenHelpContent {
  return TAB_HELP_CONTENT[tab];
}
function minigameHelpId(kind: MinigameKind | null | undefined): ScreenHelpId {
  if (kind === AMBUSH_MINIGAME) return 'pirate-ambush';
  if (kind === LANDING_MINIGAME) return 'landing-approach';
  if (kind === SCAN_MINIGAME) return 'orbiting-body';
  return 'fallback';
}

/** Phases with a direct help entry; `MINIGAME` and `END_GAME` resolve separately below. */
const PHASE_HELP_ID: Readonly<Partial<Record<GamePhase, ScreenHelpId>>> = {
  INSTALL_GATE: 'install-gate',
  SPACEPORT_WELCOME: 'spaceport-welcome',
  STAR_SYSTEM_HUB: 'star-system-hub',
  SPACEPORT_MARKET: 'spaceport-market',
  SPACEPORT_JOB_BOARD: 'job-board',
  SPACEPORT_BANK: 'spaceport-bank',
  IN_TRANSIT: 'in-transit',
  ORBITING_BODY: 'orbiting-body',
  LANDED_MINING: 'surface-mining',
  PIRATE_LOSS: 'breach-report',
};

/**
 * The help entry for the current situation; unmapped situations get the fallback.
 * An expanded drawer tab (`expandedTab`) overrides the screen entry.
 */
export function resolveScreenHelp(context: ScreenHelpContext): ScreenHelpContent {
  if (context.expandedTab) return resolveTabHelp(context.expandedTab);
  if (context.phase === 'MINIGAME') {
    return SCREEN_HELP_CONTENT[minigameHelpId(context.minigameKind)];
  }
  if (context.phase === 'END_GAME') {
    const id: ScreenHelpId =
      context.endGameOutcome === 'CODEX_VICTORY' ? 'codex-victory' : 'fallback';
    return SCREEN_HELP_CONTENT[id];
  }
  return SCREEN_HELP_CONTENT[lookup(PHASE_HELP_ID, context.phase) ?? 'fallback'];
}
