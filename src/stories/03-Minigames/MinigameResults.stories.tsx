import type { Meta, StoryObj } from '@storybook/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FullscreenStage } from '@/components/layout/FullscreenStage';
import { Screen } from '@/components/layout/Screen';
import { MinigameResults } from '@/minigames/host/MinigameResults';

const meta: Meta<typeof MinigameResults> = {
  title: '03-Minigames/Results screen',
  component: MinigameResults,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          "**MinigameResults**: the shared Results screen, laid out like the end-game card. A green check emblem and SUCCESS headline for a win, a red cross and FAILED for a loss; the final mode as a badge, the game's first summary line as the narrative, then a card of the run's facts.",
      },
    },
  },
  render: (args) => (
    <Screen chrome="none">
      <FullscreenStage
        dock={
          <ActionButton variant="default" className="min-h-[48px] w-full">
            Continue
          </ActionButton>
        }
      >
        <MinigameResults {...args} />
      </FullscreenStage>
    </Screen>
  ),
};

export default meta;
type Story = StoryObj<typeof MinigameResults>;

export const Won: Story = {
  args: {
    result: { kind: 'MINING_PROBE_LANDER', context: '', won: true, finalMode: 'LANDED' },
    lastAssist: null,
    lines: ['Touchdown at 1.4 m/s down, 0.0 m/s drift.'],
    steps: 842,
  },
};

export const Lost: Story = {
  args: {
    result: { kind: 'MINING_PROBE_LANDER', context: '', won: false, finalMode: 'CRASHED_IMPACT' },
    lastAssist: null,
    lines: ['Vertical descent speed was too high on contact.', 'Toll taken: Empty hold: -5 EN.'],
  },
};

export const QuarkFlipWon: Story = {
  args: {
    result: { kind: 'SIGNAL_JAMMER', context: '', won: true, finalMode: 'ASSIST' },
    lastAssist: { roll: 73, threshold: 50, succeeded: true },
    lines: ['The Quark landed in your favour.'],
  },
};

export const QuarkFlipLost: Story = {
  args: {
    result: { kind: 'SIGNAL_JAMMER', context: '', won: false, finalMode: 'ASSIST' },
    lastAssist: { roll: 12, threshold: 50, succeeded: false },
    lines: ['The Quark fell the wrong way.'],
  },
};
