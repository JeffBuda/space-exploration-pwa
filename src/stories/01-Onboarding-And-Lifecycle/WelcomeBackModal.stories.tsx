import type { Meta, StoryObj } from '@storybook/react';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';

const meta: Meta<typeof WelcomeBackModal> = {
  title: '01-Onboarding-And-Lifecycle/WelcomeBackModal',
  component: WelcomeBackModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**WelcomeBackModal** (the away report): a dialog centered vertically in the iOS visible viewport, shown after the page was hidden longer than 60 seconds. Finished / Gained / Waiting / Lost sections (empty ones are omitted). Resume is the primary button; the best next move sits beside it as the secondary button.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof WelcomeBackModal>;

const noop = () => undefined;

export const MiningWhileAway: Story = {
  args: {
    open: true,
    onClose: noop,
    offlineDurationDHMS: '1h 5m',
    sections: [
      {
        id: 'finished',
        title: 'Finished',
        rows: [{ id: 'mined', text: 'Mined 960 × Iron', badge: '★ New' }],
      },
      { id: 'gained', title: 'Gained', rows: [{ id: 'energy', text: '+37 EN' }] },
    ],
    cta: { label: 'Mine Sol b', onPress: noop },
  },
};

export const MixedReport: Story = {
  args: {
    open: true,
    onClose: noop,
    offlineDurationDHMS: '1d 0h 0m 0s',
    sections: [
      {
        id: 'finished',
        title: 'Finished',
        rows: [{ id: 'arrived', text: 'Arrived at Proxima' }],
      },
      { id: 'gained', title: 'Gained', rows: [{ id: 'energy', text: '+100 EN' }] },
      {
        id: 'waiting',
        title: 'Waiting',
        rows: [{ id: 'job', text: 'Deliver Amara Okafor', detail: 'Ready here · +228 CR' }],
      },
      {
        id: 'lost',
        title: 'Lost',
        rows: [
          {
            id: 'x',
            text: 'Contract expired: 5 Fe',
            detail: 'Sol → Proxima · Deposit forfeited -48 CR · Payout missed 480 CR',
          },
        ],
      },
    ],
    cta: { label: 'Deliver your contract', onPress: noop },
  },
};

export const LoanPaymentsWhileAway: Story = {
  args: {
    open: true,
    onClose: noop,
    offlineDurationDHMS: '6h 12m',
    sections: [
      {
        id: 'lost',
        title: 'Lost',
        rows: [
          {
            id: 'maintenance',
            text: 'Maintenance billed: -30 CR',
            detail: '6 hourly bill(s) while away',
          },
          {
            id: 'loans',
            text: 'Loan payments deducted: -96 CR',
            detail: 'Hourly bank-loan bills (with maintenance) while away',
          },
        ],
      },
    ],
    cta: { label: 'Check the bank', onPress: noop },
  },
};

export const NothingHappened: Story = {
  args: { open: true, onClose: noop, offlineDurationDHMS: '5m 30s', sections: [] },
};
