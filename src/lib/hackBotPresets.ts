/**
 * One-click Hack Bot snippets and the guide copy shown in the editor.
 *
 * Placeholder content: every snippet is a valid no-op until its script and copy are written.
 */
export type HackBotPresetAccountMode = 'full' | 'skim' | 'periodic' | 'strip' | 'recon' | 'pivot';

export interface HackBotPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly accountMode: HackBotPresetAccountMode;
  readonly code: string;
}

export interface HackGuideTip {
  readonly title: string;
  readonly body: string;
}

const PLACEHOLDER_CODE = [
  '# Placeholder snippet: the real script is not written yet.',
  'def on_tick(ctx, mem):',
  '    pass',
  '',
].join('\n');

function placeholderPreset(
  index: number,
  accountMode: HackBotPresetAccountMode
): HackBotPreset {
  return {
    id: `placeholder-${accountMode}`,
    label: `Placeholder preset ${index}`,
    summary: 'Placeholder summary.',
    accountMode,
    code: PLACEHOLDER_CODE,
  };
}

export const HACK_BOT_PRESETS: readonly HackBotPreset[] = [
  placeholderPreset(1, 'full'),
  placeholderPreset(2, 'skim'),
  placeholderPreset(3, 'periodic'),
  placeholderPreset(4, 'strip'),
  placeholderPreset(5, 'recon'),
  placeholderPreset(6, 'pivot'),
];

export const HACK_GUIDE_TIPS: readonly HackGuideTip[] = [
  { title: 'Placeholder tip 1', body: 'Placeholder guide copy.' },
  { title: 'Placeholder tip 2', body: 'Placeholder guide copy.' },
  { title: 'Placeholder tip 3', body: 'Placeholder guide copy.' },
];
