import type { Meta, StoryObj } from '@storybook/react';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';

const meta: Meta<typeof WelcomeBackModal> = {
  title: '01-Onboarding-And-Lifecycle/WelcomeBackModal',
  component: WelcomeBackModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
  },
};

export default meta;
type Story = StoryObj<typeof WelcomeBackModal>;

export const OfflineResumption: Story = {
  args: {
    open: true,
    onClose: () => console.log('Closed'),
    offlineDurationFormatted: '00:00:42:00',
    line1: '+42 Iron mined',
    line2: '+42 EN solar recharged',
  },
  parameters: {
    docs: {
      description: {
        story:
          '**WelcomeBackModal**: shown after the page was hidden longer than 60 seconds. Displays the offline duration as DD:HH:MM:SS plus a two-line summary of what the offline delta engine resolved (idle mining and/or solar recharge). Tapping Resume Command dismisses onto the resolved screen.',
      },
    },
  },
};

export const WelcomeBack24Hours: Story = {
  args: {
    open: true,
    onClose: () => console.log('Closed'),
    offlineDurationFormatted: '01:00:00:00',
    line1: 'Arrived at Proxima',
    line2: '+1440 EN solar recharged',
  },
  parameters: {
    docs: {
      description: {
        story:
          '**WelcomeBackModal** after a long offline period: multi-day DD:HH:MM:SS duration, arrival line when a transit completed offline, and uncapped solar energy recharge (1.0 EN/min, capped at max energy).',
      },
    },
  },
};

export const TransitProgressOnly: Story = {
  args: {
    open: true,
    onClose: () => console.log('Closed'),
    offlineDurationFormatted: '00:00:05:30',
    line1: 'Transit progress updated',
    line2: '+5 EN solar recharged',
  },
};
