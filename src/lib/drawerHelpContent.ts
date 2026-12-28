import type { DrawerTabId } from './featureFlags';
import { screenHelpEntry, type ScreenHelpContent } from './screenHelpModel';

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
  'The Discovery Codex: every element on the Periodic Table, with the ones you have found marked.',
  [
    'Track Discovery Progress: The meter shows how much of the table you have found, out of 118.',
    'Find More: Scan orbiting bodies to see what they hold, then land and mine to grow your collection.',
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
      'Hear Replies: Tap the speaker beside the microphone to have each reply read aloud, and Stop to cut one short. Choose the voice in the Game tab’s Options sub-tab.',
      'Command Examples: Every phrase the co-pilot understands is listed below, grouped by intent.',
    ]
  ),
  commandExamples: true,
};

export const TAB_PROBES_HELP = screenHelpEntry(
  'tab-probes',
  'Probes',
  'Launch recon craft and follow every one you have sent out. Each is named after an explorer.',
  [
    'Launch: Pick a class and a compass heading; a dot marks the headings that have a lane to fly.',
    'Follow One: Open a row to read its log, see what it found and jump to it on the star map.',
    'Lost Contact: A probe that runs out of range stays in the list, with its route and findings.',
  ]
);

export const TAB_PYBOT_HELP = screenHelpEntry(
  'tab-pybot',
  'PyBot',
  'Automate your ship with Python scripts you import from your library, test safely, and activate for hands-free play.',
  [
    'Import a Script: Paste or load a Python file to check it before running.',
    'Test Before Activating: Run a dry trial to preview the next command without changing the game.',
    'Manage Automation: Activate, pause, resume, reset memory, or inspect the script console.',
  ]
);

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

export const TAB_NOTES_HELP = screenHelpEntry(
  'tab-notes',
  'Notes',
  'Your saved notes. Pick one to read and edit it, or start a new one.',
  [
    'Copy Source to Note: A hacked bot’s editor copies its script here, with any fault dump attached.',
    'Long Entries: A very long entry gets a warning, and its text is kept in full.',
  ]
);

export const TAB_HACKED_BOTS_HELP = screenHelpEntry(
  'tab-hacked-bots',
  'Hacked Bots',
  'The freighter bots you have taken over. Open a bot you share a node with to edit its script.',
  [
    'Open Editor: Enabled only when the bot is at the same node as you.',
    'Arm / Commit: Only a script that validates is armed; Restore Default Script fills the editor without arming.',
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

export const TAB_STARBOT_OPTIONS_HELP = screenHelpEntry(
  'tab-starbot-options',
  'StarBot Options',
  'Choose how the co-pilot sounds when it reads its replies aloud. Your choices stay on this device.',
  [
    'Speak Replies: Turn it on to hear every reply. The chat’s speaker button does the same.',
    'Voice: Pick any voice installed on this device, or leave it on Automatic.',
    'Rate: Slide left to slow the voice down, right to speed it up.',
    'Pitch: Slide left for a deeper voice, right for a higher one.',
    'Test Voice: Hear a sample. Tap it once if replies stay silent on an iPhone.',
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
  cargo: TAB_HOLD_HELP,
  chat: TAB_STARBOT_HELP,
  probes: TAB_PROBES_HELP,
  pybot: TAB_PYBOT_HELP,
  log: TAB_LOG_HELP,
  financials: TAB_FINANCIALS_HELP,
  loans: TAB_LOANS_HELP,
  notes: TAB_NOTES_HELP,
  hackedBots: TAB_HACKED_BOTS_HELP,
  game: TAB_GAME_HELP,
  starbotOptions: TAB_STARBOT_OPTIONS_HELP,
  debug: TAB_DEVELOPER_HELP,
  achievements: TAB_MILESTONES_HELP,
  next: TAB_NEXT_HELP,
  elements: TAB_ELEMENTS_HELP,
};

/** The help entry for an expanded drawer sub-tab. */
export function resolveTabHelp(tab: DrawerTabId): ScreenHelpContent {
  return TAB_HELP_CONTENT[tab];
}
