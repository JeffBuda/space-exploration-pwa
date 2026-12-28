import type { Meta, StoryObj } from '@storybook/react';
import { PwaUpdateBanner } from '@/components/layout/PwaUpdateBanner';

const meta: Meta<typeof PwaUpdateBanner> = {
  title: '01-Onboarding-And-Lifecycle/PwaUpdateBanner',
  component: PwaUpdateBanner,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
  },
};

export default meta;
type Story = StoryObj<typeof PwaUpdateBanner>;

export const UpdateReady: Story = {
  args: {
    onReload: () => console.log('Reload'),
    onDismiss: () => console.log('Later'),
  },
  parameters: {
    docs: {
      description: {
        story:
          '**PwaUpdateBanner**: shown when a new service worker is installed and waiting (the "prompt" update strategy). It is non-modal, so the game keeps running; **Reload** activates the new version and reloads (the saved run in IndexedDB is untouched), **Later** hides it for this page load.',
      },
    },
  },
};

export const Applying: Story = {
  args: { ...UpdateReady.args, applying: true },
  parameters: {
    docs: {
      description: {
        story:
          'After **Reload** is tapped the button reads **Updating…** and cannot be tapped again. The page restarts as soon as the new version takes over, or after a few seconds if the browser never reports it.',
      },
    },
  },
};
