/**
 * A game's UI never owns a game timer: frames come from `src/lib/frameSource.ts` and time
 * advances only through engine actions. Shared by eslint.config.js and its own test.
 */
const TIMER_GLOBALS = [
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'setTimeout',
  'setInterval',
];

const UI_FILES = [
  'src/components/**/*.{ts,tsx}',
  'src/app/**/*.{ts,tsx}',
  'src/hooks/useMinigame*.{ts,tsx}',
  'src/minigames/**/ui/**/*.{ts,tsx}',
];

/** UI timers that never touch game outcomes. Add a file here only with a reason. */
/** The "Copied!" confirmation of the Log tab's copy buttons: a label reset, not game time. */
const NON_GAME_TIMERS = ['src/components/layout/drawer/CopyTextButton.tsx'];

const blocks = [
  {
    files: UI_FILES,
    ignores: ['**/*.test.{ts,tsx}', 'src/stories/**', ...NON_GAME_TIMERS],
    rules: {
      'no-restricted-globals': [
        'error',
        ...TIMER_GLOBALS.map((name) => ({
          name,
          message: `${name} is not allowed in game UI or minigame hooks: use FrameSource from src/lib/frameSource.ts, and let the engine own time.`,
        })),
      ],
    },
  },
];

module.exports = { blocks };
