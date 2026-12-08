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
          '**HelpBar**: Elemental strip for a dismissible high-priority notice (expired contract or probe report), shown immediately above the action dock.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HelpBar>;

export const ContractExpiredAlert: Story = {
  name: 'Alert (dismissible warning)',
  args: {
    alert: {
      message:
        'Amara Okafor (Sol → Kepler). Deposit forfeited: -48 CR. Contract value: 480 CR. 0 / 4 slots active.',
      moreCount: 1,
      onDismiss: () => {},
    },
  },
};

export const ProbeReport: Story = {
  name: 'Probe report (dismissible X, 44×44)',
  args: {
    alert: {
      variant: 'probe',
      message: 'Survey Probe (NE) lost contact at Kepler after mapping 4 systems.',
      onDismiss: () => {},
    },
  },
};
