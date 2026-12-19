import type { DrawerTabId } from './featureFlags';
import { screenHelpEntry, type ScreenHelpContent } from './screenHelpModel';

export const TAB_MAP_HELP = screenHelpEntry(
  'tab-map',
  'Map',
  'An interactive chart of known star systems, routes, and local details, with controls to inspect nodes, plan hops, and launch travel.',
  [
    'Inspect & Toggle Info: Switch info views to check planets, Codex clues, risk, or port availability before committing to a hop.',
    'Build & Set Course: Add or adjust hops along a route, check the Energy cost and travel time, then set your course.',
    'Begin Transit: Launch along your plotted route when you are within your Energy budget.',
  ]
);

export const TAB_ROUTE_HELP = screenHelpEntry(
  'tab-route',
  'Route',
  'The course you have plotted, stop by stop, with the Energy each hop costs and the total your trip needs.',
  [
    'Review the Stops: Check each hop and its Energy cost before you commit to the trip.',
    'Edit the Course: Remove a stop to shorten the trip, or clear the course and plot it again.',
    'Begin Transit: Launch along the plotted course once your Energy covers every hop.',
  ]
);

export const TAB_PROBE_HELP = screenHelpEntry(
  'tab-probe',
  'Probe',
  'Unmanned probes you buy at a Spaceport and send out on a compass heading to scout the lanes beyond your reach.',
  [
    'Stock Up: Recon probes are cheaper but cannot scan the systems they reach. Survey probes cost more, fly farther and scan.',
    'Set a Heading: Pick a compass direction. The probe follows the nearest unvisited lane that way and never turns back.',
    'Lost Contact: A probe retires when no forward lane is left or the next lane is beyond its range.',
  ]
);

export const TAB_HOLD_HELP = screenHelpEntry(
  'tab-hold',
  'Hold',
  'The elements you are carrying in the cargo hold, ready to sell at a Spaceport market or deliver for a contract.',
  [
    'Review Cargo: Check which elements and quantities are aboard before you trade or jump.',
    'Sell or Deliver: Sell at a Spaceport market, or hand over the cargo a contract asks for at its destination.',
  ]
);

export const TAB_MILESTONES_HELP = screenHelpEntry(
  'tab-milestones',
  'Milestones',
  'Your achievement ladder: the milestones you have unlocked, your overall progress and the goal to chase next.',
  [
    'Track Progress: The meter shows how much of the ladder you have completed.',
    'Chase the Goal: The goal card names your next milestone and why it matters.',
    'See the Details: Tap a milestone row to read what it is and how it helps.',
  ]
);

export const TAB_NEXT_HELP = screenHelpEntry(
  'tab-next',
  'Next',
  "Your run's to-do list: the contracts you have accepted, the goal to chase and suggested stops for your next jump.",
  [
    'Deliver Contracts: Active contracts list their destinations, deadlines and payouts. Complete a delivery at its destination port.',
    'Suggested Stops: Each pick names a system worth visiting, with a Go button to head there.',
    'Check the Goal: The goal card shows your next milestone and why it matters.',
  ]
);

export const TAB_ELEMENTS_HELP = screenHelpEntry(
  'tab-elements',
  'Elements',
  'The Discovery Codex: every element on the Periodic Table, with the ones you have found and the clues to the rest.',
  [
    'Track Discovery Progress: The meter shows how much of the table you have found, out of 118.',
    'Follow a Hint: An undiscovered element with a clue names the revealed system that hints at it.',
    'Find More: Scan orbiting bodies and mine safe surfaces to grow your collection.',
  ]
);

export const TAB_STARBOT_HELP: ScreenHelpContent = {
  ...screenHelpEntry(
    'tab-starbot',
    'StarBot',
    "Your ship's co-pilot chat: ask questions about your ship and the galaxy, or type commands to act.",
    [
      'Ask a Question: Type a plain question about your ship, your Credits or where you are.',
      'Confirm Changes: Actions that change the game wait for your confirmation before they run.',
      'Command Examples: Every phrase the co-pilot understands is listed below, grouped by intent.',
    ]
  ),
  commandExamples: true,
};

export const TAB_LOG_HELP = screenHelpEntry(
  'tab-log',
  'Log',
  'A chronological record of what has happened on this run: jumps, scans, landings, trades, discoveries and alerts.',
  [
    'Filter Entries: Pick a type to show only the events you need.',
    'Clear Alerts: Contract alerts stay until you dismiss them, and opening this panel marks new alerts as read.',
    'Trace Events: Scroll back to see what happened and when, or copy the text to share it.',
  ]
);

export const TAB_FINANCIALS_HELP = screenHelpEntry(
  'tab-financials',
  'Financials',
  'Your balance sheet: what you own, what you owe and your net worth, with an hourly outlook of the bills still to come.',
  [
    'Compare Assets and Liabilities: Net worth is assets minus debts, loan interest included.',
    'Watch the Runway: The hourly outlook shows the bills due next and how long your Credits will last.',
    'Pay Down Loans: Open the Loans sub-tab under Comms, tap Pay Balance and confirm to settle a loan early and waive future interest.',
    'Mining Colonies: pay upfront, then earn hourly Credits with no upkeep.',
  ]
);

export const TAB_LOANS_HELP = screenHelpEntry(
  'tab-loans',
  'Loans',
  'Your active bank loans: what you owe, what settling each one costs today, and Pay Balance behind a confirmation sheet.',
  [
    'Review a Loan: Each row shows the principal left, accrued interest and the early-payoff price.',
    "Pay One Off: Tap Pay Balance, check the cash it leaves and the warning when it will not cover the next hour's bills, then confirm to settle.",
  ]
);

export const TAB_GAME_HELP = screenHelpEntry(
  'tab-game',
  'Game',
  'Session controls relocated from the top-right HUD overflow menu, covering saves, run management, and app preferences.',
  [
    'Save, Load & Run Controls: Export or import progress or load a save as applicable, or start a fresh run for a clean slate.',
    'Preferences & Maintenance: Adjust hint and help settings, force a UI update, or check install utilities without disrupting your active screen.',
  ]
);

export const TAB_DEVELOPER_HELP = screenHelpEntry(
  'tab-developer',
  'Developer',
  'Test tools for trying the game out: set Credits and Energy, start any arcade game, and read the debug log.',
  [
    'Set Test Values: Change Credits, Energy or the bankruptcy limit to reach the situation you want to test.',
    'Start Any Arcade Game: Launch one game from the list to see how it plays.',
    'Read the Debug Log: Filter the entries and copy them when you report a problem.',
  ]
);

/** Help for each bottom-drawer sub-tab, shown while that sub-tab is expanded. */
export const TAB_HELP_CONTENT: Readonly<Record<DrawerTabId, ScreenHelpContent>> = {
  nav: TAB_MAP_HELP,
  route: TAB_ROUTE_HELP,
  probe: TAB_PROBE_HELP,
  cargo: TAB_HOLD_HELP,
  chat: TAB_STARBOT_HELP,
  log: TAB_LOG_HELP,
  financials: TAB_FINANCIALS_HELP,
  loans: TAB_LOANS_HELP,
  game: TAB_GAME_HELP,
  debug: TAB_DEVELOPER_HELP,
  achievements: TAB_MILESTONES_HELP,
  next: TAB_NEXT_HELP,
  elements: TAB_ELEMENTS_HELP,
};

/** The help entry for an expanded drawer sub-tab. */
export function resolveTabHelp(tab: DrawerTabId): ScreenHelpContent {
  return TAB_HELP_CONTENT[tab];
}
