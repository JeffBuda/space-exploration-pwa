import type { Meta, StoryObj } from '@storybook/react';
import { MinigameResultDock } from '@/components/game/MinigameResultDock';
import { noop } from '@/lib/noop';

const meta: Meta<typeof MinigameResultDock> = {
  title: '02-Core-Shell-And-Map/MinigameResultDock',
  component: MinigameResultDock,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**MinigameResultDock**: the dock under a finished minigame while its result is held for acknowledgement. It words the verdict, says what Continue does (a practice run returns to its origin screen applying nothing), and carries the one tap back to the game.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MinigameResultDock>;

export const _01_PracticeWin: Story = {
  name: '01_PracticeWin',
  args: {
    view: {
      title: 'Soldiering',
      headline: 'Soldiering: you made it.',
      tone: 'success',
      detail:
        'Practice run — nothing was spent or applied. Continue returns you to the star system hub.',
    },
    onContinue: noop,
  },
};

export const _02_PracticeLossByAssist: Story = {
  name: '02_PracticeLossByAssist',
  args: {
    view: {
      title: 'Pirate Ambush',
      headline: 'Pirate Ambush: not this time, by d100 roll.',
      tone: 'danger',
      detail: 'Practice run — nothing was spent or applied. Continue returns you to the spaceport.',
    },
    onContinue: noop,
  },
};

export const _03_FaultedGame: Story = {
  name: '03_FaultedGame',
  args: {
    view: {
      title: 'Mining Probe Lander',
      headline: "Mining Probe Lander couldn't run — the d100 assist decided.",
      tone: 'caution',
      detail: 'Continue settles this result.',
    },
    onContinue: noop,
  },
};
