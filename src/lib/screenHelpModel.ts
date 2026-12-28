/**
 * Shape of the HUD `Help` pill copy. The wording lives in `screenHelpContent.ts`
 * (screens) and `drawerHelpContent.ts` (bottom-drawer sub-tabs); the modal only
 * renders the resolved entry. Copy rules (enforced by the unit test): under 90
 * words per entry, no internal state or component names, and the body never
 * repeats the screen title (the modal header already shows it).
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
  | 'codex-victory'
  | 'tab-hold'
  | 'tab-starbot'
  | 'tab-probes'
  | 'tab-pybot'
  | 'tab-log'
  | 'tab-financials'
  | 'tab-loans'
  | 'tab-notes'
  | 'tab-hacked-bots'
  | 'tab-game'
  | 'tab-starbot-options'
  | 'tab-developer'
  | 'tab-milestones'
  | 'tab-next'
  | 'tab-elements'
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
  /** Lists what each map badge means under the guidance (the Star Map screens). */
  readonly badgeLegend?: boolean;
}

export function screenHelpEntry(
  id: ScreenHelpId,
  title: string,
  summary: string,
  nextSteps: readonly string[]
): ScreenHelpContent {
  return { id, title, summary, nextSteps };
}
