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
    offlineDurationDHMS: '42s',
    line1: '+42 Iron mined',
  },
  parameters: {
    docs: {
      description: {
        story:
          '**WelcomeBackModal**: shown after the page was hidden longer than 60 seconds. Displays the offline duration in days/hours/minutes/seconds plus a summary line of what the offline delta engine resolved. Tapping Resume dismisses onto the resolved screen.',
      },
    },
  },
};

export const WelcomeBack24Hours: Story = {
  args: {
    open: true,
    onClose: () => console.log('Closed'),
    offlineDurationDHMS: '1d 0h 0m 0s',
    line1: 'Arrived at Proxima',
  },
  parameters: {
    docs: {
      description: {
        story:
          '**WelcomeBackModal** after a long offline period: multi-day duration, arrival line when a transit completed offline.',
      },
    },
  },
};

export const TransitProgressOnly: Story = {
  args: {
    open: true,
    onClose: () => console.log('Closed'),
    offlineDurationDHMS: '5m 30s',
    line1: 'Transit progress updated',
  },
};
