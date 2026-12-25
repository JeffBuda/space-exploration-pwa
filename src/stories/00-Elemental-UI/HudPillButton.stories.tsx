import type { Meta, StoryObj } from '@storybook/react';
import { CircleHelp, Compass } from 'lucide-react';
import { HudPillButton } from '@/components/elements/HudPillButton';
import { noop } from '@/lib/noop';

const meta: Meta<typeof HudPillButton> = {
  title: '00-Elemental-UI/HudPillButton',
  component: HudPillButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**HudPillButton**: a compact muted pill with an icon and a word, for the HUD `Help` and `Next?` buttons. The pill matches the sibling HUD chips; the button around it keeps a 44px touch target.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HudPillButton>;

export const Help: Story = {
  args: { icon: CircleHelp, label: 'Help', 'aria-label': 'Help', onClick: noop },
};

export const NextStep: Story = {
  args: { icon: Compass, label: 'Next?', 'aria-label': 'Next step: Scan Cantor b', onClick: noop },
};
