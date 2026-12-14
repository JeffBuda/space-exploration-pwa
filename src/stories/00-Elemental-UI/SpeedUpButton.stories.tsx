import type { Meta, StoryObj } from '@storybook/react';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { TIME_SKIP_CONFIG } from '@/engine/constants';

const meta: Meta<typeof SpeedUpButton> = {
  title: '00-Elemental-UI/SpeedUpButton',
  component: SpeedUpButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component: `**SpeedUpButton**: The shared tap-to-go-faster button (⚡ label ×N). Rapid taps raise the combo tier and each tap skips more game seconds; the streak decays after ${TIME_SKIP_CONFIG.decayMs} ms without a tap and caps at tier ${TIME_SKIP_CONFIG.maxTier}. All tuning comes from \`TIME_SKIP_CONFIG\` in \`src/engine/constants.ts\` — balance the mechanic there only. Used by the warp (Tap to go faster) and mining (Tap to accelerate) action docks; taps dispatch \`TIME_SKIP_CLICK\` via their \`onTap\` callback.`,
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SpeedUpButton>;

export const _01_BaseTap: Story = {
  name: '01_BaseTap',
  args: {},
  parameters: {
    docs: {
      description: {
        story: 'Default warp wording at the base multiplier (×1).',
      },
    },
  },
};

export const _02_RapidTapping: Story = {
  name: '02_RapidTapping',
  args: {},
  parameters: {
    docs: {
      description: {
        story:
          'Tap rapidly: the ×N multiplier grows as the combo tier rises. Pause for longer than the decay window and it drops back to ×1.',
      },
    },
  },
};

export const _03_CustomLabel: Story = {
  name: '03_CustomLabel',
  args: { label: 'Tap to accelerate' },
  parameters: {
    docs: {
      description: {
        story: 'The mining wording reuses the same button with a custom label.',
      },
    },
  },
};

export const _04_Inline: Story = {
  name: '04_Inline',
  args: { tall: false },
  parameters: {
    docs: {
      description: {
        story: '`tall={false}` drops the 72px full-width thumb-zone sizing for an inline button.',
      },
    },
  },
};

export const _05_DisabledState: Story = {
  name: '05_DisabledState',
  args: { disabled: true },
  parameters: {
    docs: {
      description: {
        story: 'Disabled SpeedUpButton — visually dimmed, no tap response.',
      },
    },
  },
};
