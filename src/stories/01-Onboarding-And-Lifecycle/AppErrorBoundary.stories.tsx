import type { Meta, StoryObj } from '@storybook/react';
import { AppErrorFallback } from '@/components/layout/AppErrorBoundary';

const meta: Meta<typeof AppErrorFallback> = {
  title: '01-Onboarding-And-Lifecycle/AppErrorFallback',
  component: AppErrorFallback,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
  },
};

export default meta;
type Story = StoryObj<typeof AppErrorFallback>;

export const RenderErrorRecovery: Story = {
  args: {
    message: "Cannot destructure property 'name' from null or undefined value",
    onReload: () => console.log('Reload app'),
  },
  parameters: {
    docs: {
      description: {
        story:
          '**AppErrorFallback**: displayed by `AppErrorBoundary` when the root React tree throws during render. Replaces a blank screen with a readable error message, a **Reload app** button, and the PWA update banner if a newer version is waiting.',
      },
    },
  },
};
