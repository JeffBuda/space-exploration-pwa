import type { Meta, StoryObj } from '@storybook/react';
import { HelpBar } from '@/components/elements/HelpBar';

const meta: Meta<typeof HelpBar> = {
  title: '00-Elemental-UI/HelpBar',
  component: HelpBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**HelpBar**: Elemental read-only help strip. A small block of static text shown immediately above the action dock that explains the current screen and what its call-to-action buttons do. Renders nothing when the text is empty.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HelpBar>;

export const Default: Story = {
  args: {
    text: 'Star system hub. Tap a body to orbit and scan it. Open Star Chart to plot a route.',
  },
};

export const Empty: Story = {
  args: { text: '' },
};

export const ContractExpiredAlert: Story = {
  name: 'Alert (dismissible warning)',
  args: {
    text: 'Star system hub. Tap a body to orbit and scan it.',
    alert: {
      message:
        'Contract expired: Amara Okafor (Sol → Kepler). Deposit forfeited: -48 CR. Contract value: 480 CR. 0 / 4 slots active.',
      moreCount: 1,
      onDismiss: () => {},
    },
  },
};

export const ProbeReport: Story = {
  name: 'Probe report (dismissible X, 44×44)',
  args: {
    text: 'Star system hub. Tap a body to orbit and scan it.',
    alert: {
      variant: 'probe',
      message: 'Survey Probe (NE) lost contact at Kepler after mapping 4 systems.',
      onDismiss: () => {},
    },
  },
};
