import type { Meta, StoryObj } from '@storybook/react';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { ADV_LONG_LABEL } from '@/stories/adversarialContent';

const meta: Meta<typeof CadenceClickerButton> = {
  title: '00-Elemental-UI/CadenceClickerButton',
  component: CadenceClickerButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**CadenceClickerButton**: Elemental button solving the cadence-scaling tap problem. First tap = 1 unit, then scales exponentially via `Math.pow(1.35, tier)`. Resets to 1 after >1s pause. Caps at tier 20. Covers base single-step tap, rapid-tap acceleration (2x, 4x, 8x), decay when pausing, and disabled/complete states.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CadenceClickerButton>;

export const _01_BaseTap: Story = {
  name: '01_BaseTap',
  args: {
    label: 'Time-Skip',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Single tap yields 1 unit per tap (base tier 0). Combo resets after 1 second of inactivity.',
      },
    },
  },
};

export const _02_RapidAcceleration: Story = {
  name: '02_RapidAcceleration',
  args: {
    label: 'Rapid Tap',
    showFeedback: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Rapid tapping builds combo tier: tier 1 = 2x, tier 2-3 = 4x, tier 4+ = 8x+. Feedback line shows live combo and per-tap amount.',
      },
    },
  },
};

export const _03_DecayBehavior: Story = {
  name: '03_DecayBehavior',
  args: {
    label: 'Decay Demo',
    showFeedback: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Pause tapping for >1 second to observe decay back to base tier (1x / 1 unit). The feedback line updates in real time.',
      },
    },
  },
};

export const _04_DisabledState: Story = {
  name: '04_DisabledState',
  args: {
    label: 'Disabled',
    disabled: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Disabled CadenceClickerButton — visually dimmed, no tap response, no feedback updates.',
      },
    },
  },
};

export const _05_Tall: Story = {
  name: '05_Tall',
  args: { label: 'Tap to accelerate', tall: true },
  parameters: {
    docs: {
      description: {
        story:
          '`tall` makes the main tap of a screen a 72px-high thumb-zone target (used by Tap to accelerate on the mining screen).',
      },
    },
  },
};

export const _06_AdversarialContent: Story = {
  name: '06_AdversarialContent',
  args: { label: ADV_LONG_LABEL, tall: true, showFeedback: true },
  render: (a) => (
    <div className="p-4">
      <CadenceClickerButton {...a} />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic tap label on the tall thumb target with the feedback line on. The label stays inside the button and the combo readout stays clear below it. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
