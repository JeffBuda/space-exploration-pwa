import type { GamePhase, EndGameOutcomeKind } from '@/engine/gameStateMachine.types';
import {
  AMBUSH_MINIGAME,
  LANDING_MINIGAME,
  SCAN_MINIGAME,
  type MinigameKind,
} from '@/engine/minigames/minigame.types';
import type { ColonyStatusView } from '@/engine/colony.types';
import { COLONY_CONSTANTS, MAX_ACTIVE_LOANS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { lookup } from './records';
import type { DrawerTabId } from './featureFlags';
import { screenHelpEntry, type ScreenHelpContent, type ScreenHelpId } from './screenHelpModel';
import {
  TAB_HOLD_HELP,
  TAB_STARBOT_HELP,
  TAB_PROBES_HELP,
  TAB_PYBOT_HELP,
  TAB_LOG_HELP,
  TAB_FINANCIALS_HELP,
  TAB_LOANS_HELP,
  TAB_NOTES_HELP,
  TAB_HACKED_BOTS_HELP,
  TAB_GAME_HELP,
  TAB_STARBOT_OPTIONS_HELP,
  TAB_DEVELOPER_HELP,
  TAB_MILESTONES_HELP,
  TAB_NEXT_HELP,
  TAB_ELEMENTS_HELP,
  resolveTabHelp,
} from './drawerHelpContent';

export type { ScreenHelpContent, ScreenHelpId } from './screenHelpModel';
export { TAB_HELP_CONTENT, resolveTabHelp } from './drawerHelpContent';

/** The facts the resolver needs; the app layer reads them off the game state. */
export interface ScreenHelpContext {
  readonly phase: GamePhase;
  readonly endGameOutcome?: EndGameOutcomeKind | null;
  readonly minigameKind?: MinigameKind | null;
  /**
   * The bottom-drawer sub-tab currently expanded, or `null`/omitted when the
   * drawer is collapsed. An expanded sub-tab overrides the screen entry: the
   * player is looking at that sub-tab, so the help describes it.
   */
  readonly expandedTab?: DrawerTabId | null;
  /** The orbited body's colony: none yet, a build under way or a running colony. Omitted reads as none. */
  readonly colony?: ColonyStatusView['kind'];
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

const STAR_SYSTEM_HUB_HELP: ScreenHelpContent = {
  ...screenHelpEntry('star-system-hub', 'Star Map', 'Plot routes and read the galaxy.', [
    'Select: Tap a star, or a planet or moon in your own system, to open its sheet. Its button charts, scans or goes there; nothing changes until you press it.',
    'Center and Orbit: Re-center on your ship, or frame your system.',
    'Zoom: Slide the bar. Below 0.75x names and lane lengths fade. Scanned systems show orbits at 1.5x; moons and spaceport stock at 3.5x.',
  ]),
  badgeLegend: true,
};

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

const IN_TRANSIT_HELP: ScreenHelpContent = {
  ...screenHelpEntry(
    'in-transit',
    'Star Travel',
    "You're in warp transit between star systems, watching your jump timer count down toward your next stop.",
    [
      'Speed Up Your Jump: Tap the thruster boost button rapidly to accelerate your countdown, or wait while progress continues even when the app is closed.',
      "Arrive at Your Destination: When the timer reaches zero, you'll drop into the next star system (or straight into its Spaceport if it has one).",
      'Survive a Pirate Ambush: Raiders may occasionally intercept you mid-jump — tapping fast lets you evade them with your cargo intact.',
    ]
  ),
  badgeLegend: true,
};

const CODEX_SIZE = String(TOTAL_CODEX_ELEMENTS);

const ORBITING_BODY_HELP = screenHelpEntry(
  'orbiting-body',
  'Orbiting Body',
  "You're in high orbit around a planet or moon. Scan it to reveal the elements you can mine.",
  [
    'Scan the Surface: Run the orbital scan, or tap rapidly to speed it up.',
    'Land: Once scanned, descend to mine its elements.',
    `Build a Colony: Pay ${String(COLONY_CONSTANTS.ESTABLISH_COST_CR)} CR for hourly Credits that buy probes and pay bills on the way to all ${CODEX_SIZE} elements. The info button explains the tiers.`,
    'Back to System: Return to system orbit to pick another body or plot a jump.',
  ]
);

const ORBITING_COLONY_BUILD_HELP = screenHelpEntry(
  'orbiting-body',
  'Orbiting Body',
  `A mining colony is being built here. Its profit share rises one whole percent at a time; each tier takes ${String(COLONY_CONSTANTS.TIER_BUILD_TIME_MULTIPLIER)}× as long as the last.`,
  [
    'Speed It Up: Tap to accelerate. It builds while the app is closed too.',
    `Finish: Once you hold ${String(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT)}%, open Colony Status to lock in your share. Taking off forfeits partial progress.`,
    'See Proceeds: In Comms, Financials shows each finished colony’s hourly pay and total profit.',
    `Why It Matters: Hourly income buys probes and covers bills on the way to all ${CODEX_SIZE} elements.`,
  ]
);

const ORBITING_COLONY_ACTIVE_HELP = screenHelpEntry(
  'orbiting-body',
  'Orbiting Body',
  'A mining colony here pays you a share of the elements mined, every hour, with no upkeep.',
  [
    'See Proceeds: In Comms, Financials shows each colony’s share, hourly pay and total profit.',
    `Victory: Colony income is paid before bills, so it keeps you solvent and funds probes toward all ${CODEX_SIZE} elements.`,
    'Build More: Every planet and moon can host its own colony.',
    'Land or Leave: Mine here, or return to the system.',
  ]
);

/** The orbit guidance for each colony state; every variant is the same help screen (one id). */
export const ORBITING_BODY_HELP_BY_COLONY: Readonly<
  Record<ColonyStatusView['kind'], ScreenHelpContent>
> = {
  none: ORBITING_BODY_HELP,
  establishing: ORBITING_COLONY_BUILD_HELP,
  active: ORBITING_COLONY_ACTIVE_HELP,
};

const LANDING_APPROACH_HELP = screenHelpEntry(
  'landing-approach',
  'Landing Approach',
  "You're descending toward the surface — piloting your probe onto a flat pad, or letting your ship's auto-landing roll settle the outcome.",
  [
    'Land Safely to Start Mining: Touch down gently on a flat pad (or accept a passing auto-landing roll) to reach the surface and begin extracting elements.',
    'Watch Out for Hazards: Crashing or missing the flat pad costs Energy and returns you to orbit.',
    'Abort Descent: Break off your approach and return to the star system hub before touchdown.',
  ]
);

const SURFACE_MINING_HELP = screenHelpEntry(
  'surface-mining',
  'Surface Mining',
  "You're landed on the surface, extracting Periodic Table elements. Your solar arrays are stowed while mining, so Energy pauses until you take off again.",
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

const CODEX_VICTORY_HELP = screenHelpEntry(
  'codex-victory',
  'Codex Victory',
  "Congratulations, Captain! You've discovered all 118 elements of the Periodic Table and completed your primary expedition Codex.",
  [
    'Continue in Endless Play Mode: Return to Sol with your discoveries and Prestige stats intact to keep exploring the galaxy freely.',
    'Start a New Run: Reset your ship, Credits, and Codex to chart a brand-new universe from scratch.',
  ]
);

const FALLBACK_HELP = screenHelpEntry(
  'fallback',
  'Help',
  'Your ship is underway and its solar arrays are recharging Energy while you explore. The Star Map is your main screen; the tabs below hold your cargo, missions, messages, and game tools.',
  [
    'Use the Star Map: Chart a course to a nearby star when you have enough Energy for the jump.',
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
  'codex-victory': CODEX_VICTORY_HELP,
  'tab-hold': TAB_HOLD_HELP,
  'tab-starbot': TAB_STARBOT_HELP,
  'tab-probes': TAB_PROBES_HELP,
  'tab-pybot': TAB_PYBOT_HELP,
  'tab-log': TAB_LOG_HELP,
  'tab-financials': TAB_FINANCIALS_HELP,
  'tab-loans': TAB_LOANS_HELP,
  'tab-notes': TAB_NOTES_HELP,
  'tab-hacked-bots': TAB_HACKED_BOTS_HELP,
  'tab-game': TAB_GAME_HELP,
  'tab-starbot-options': TAB_STARBOT_OPTIONS_HELP,
  'tab-developer': TAB_DEVELOPER_HELP,
  'tab-milestones': TAB_MILESTONES_HELP,
  'tab-next': TAB_NEXT_HELP,
  'tab-elements': TAB_ELEMENTS_HELP,
  fallback: FALLBACK_HELP,
};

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
  if (context.phase === 'ORBITING_BODY') {
    return ORBITING_BODY_HELP_BY_COLONY[context.colony ?? 'none'];
  }
  return SCREEN_HELP_CONTENT[lookup(PHASE_HELP_ID, context.phase) ?? 'fallback'];
}
