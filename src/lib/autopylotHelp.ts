/**
 * AutoPylot help copy, shared by the HUD help dialog and StarBot's "autopylot help" reply so the
 * two can never disagree.
 */

export interface AutopylotHelpSection {
  readonly heading: string;
  readonly body: string;
}

export const AUTOPYLOT_HELP_SECTIONS: readonly AutopylotHelpSection[] = [
  {
    heading: 'What it does',
    body: 'AutoPylot runs a script that flies, scans and mines for you while you watch the HUD. It stops on a fault or when you quit.',
  },
  {
    heading: 'Start it',
    body: 'Open the PyBot tab in the bottom drawer, pick a script or the AutoBot Survey Charter, and tap Activate.',
  },
  {
    heading: 'Pause and resume',
    body: 'Pause keeps manual flight on. Resume continues a paused or faulted script.',
  },
  {
    heading: 'Quit',
    body: 'Quit stops AutoPylot and hides this row. Your credits, cargo, contracts, location and map are kept. Activate it again from the PyBot tab.',
  },
  {
    heading: 'Edit it',
    body: 'In the PyBot tab, choose a script from the Library and change its code in the editor. Test now checks it without changing your ship; Activate runs it.',
  },
  {
    heading: 'Faults',
    body: 'A fault stops the script and names the line that failed. Fix the code, then tap Resume.',
  },
  {
    heading: 'StarBot',
    body: 'Say "autopylot pause", "autopylot resume", "autopylot quit", "autopylot edit" or "autopylot help".',
  },
];

export const AUTOPYLOT_QUIT_CONFIRMATION = {
  title: 'Quit AutoPylot?',
  description:
    'AutoPylot stops now and this row leaves the HUD. Your credits, cargo, contracts, location and map are kept. Activate AutoPylot again from the PyBot tab.',
} as const;
