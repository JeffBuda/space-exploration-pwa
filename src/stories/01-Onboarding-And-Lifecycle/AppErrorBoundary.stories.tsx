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

export const StaleInstallRecovery: Story = {
  args: {
    message: 'Importing a module script failed.',
    onReload: () => console.log('Reload app'),
  },
  parameters: {
    docs: {
      description: {
        story:
          'A part of the app could not be downloaded, which is what a page that outlived an update sees: its old files are gone from the server. The screen says so instead of calling it a display error; **Reload app** loads the new version.',
      },
    },
  },
};
