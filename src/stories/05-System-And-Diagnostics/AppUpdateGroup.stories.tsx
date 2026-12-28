import type { Meta, StoryObj } from '@storybook/react';
import { AppUpdateGroupView } from '@/components/layout/drawer/AppUpdateGroup';
import { noop } from '@/lib/noop';
import type { InstallInfo } from '@/lib/installInfo';

const SITE = 'https://example.github.io/space-exploration-pwa/';

const DEV: InstallInfo = {
  channel: 'dev',
  channelLabel: 'Development (main)',
  address: `${SITE}dev/`,
  openedAt: null,
};

const meta: Meta<typeof AppUpdateGroupView> = {
  title: '05-System-And-Diagnostics/AppUpdateGroup',
  component: AppUpdateGroupView,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
  args: {
    version: '1.0.23',
    install: DEV,
    installedAt: Date.UTC(2026, 11, 28, 19, 42, 15),
    checkedAt: Date.UTC(2026, 11, 28, 21, 5, 3),
    updateReady: false,
    canCheck: true,
    checkState: 'idle',
    onCheck: noop,
    onReload: noop,
    forceState: 'idle',
    onForceUpdate: noop,
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-[390px] bg-background p-2">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AppUpdateGroupView>;

export const Idle: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '**Version & updates**: the Game tab names the build (version, channel, full address) and offers **Check for updates**, which asks the server for a newer service worker right now.',
      },
    },
  },
};

export const Checking: Story = { args: { checkState: 'checking' } };

export const UpToDate: Story = { args: { checkState: 'current' } };

export const Offline: Story = { args: { checkState: 'offline' } };

export const CheckFailed: Story = { args: { checkState: 'failed' } };

export const UpdateReady: Story = {
  args: { updateReady: true },
  parameters: {
    docs: {
      description: {
        story:
          'A newer version is installed and waiting; the button turns into **Reload to update**, which keeps the saved run.',
      },
    },
  },
};

export const Evergreen: Story = {
  args: {
    install: {
      channel: 'evergreen',
      channelLabel: 'Evergreen (newest release)',
      address: SITE,
      openedAt: null,
    },
    version: '1.0.1',
  },
};

export const ReleaseSnapshot: Story = {
  args: {
    install: {
      channel: 'release',
      channelLabel: 'Release 1.0.1',
      address: `${SITE}prod/1.0.1/`,
      openedAt: null,
    },
    version: '1.0.1',
    checkState: 'current',
  },
};

export const WrongBundleServed: Story = {
  args: {
    install: {
      channel: 'evergreen',
      channelLabel: 'Evergreen (newest release)',
      address: SITE,
      openedAt: `${SITE}dev/`,
    },
    version: '1.0.1',
  },
  parameters: {
    docs: {
      description: {
        story:
          'The page was opened at the `dev/` address but the code running is the evergreen build: an old service worker is answering for `dev/`.',
      },
    },
  },
};

export const NoServiceWorker: Story = { args: { canCheck: false } };

export const ForceUpdateWorking: Story = {
  args: { forceState: 'working' },
  parameters: {
    docs: {
      description: {
        story:
          "**Force UI Update (Preserve Save)** asks first, then drops this page's service worker and cached files and reloads from the server. The saved run is not touched, and nothing changes while offline.",
      },
    },
  },
};

export const ForceUpdateOffline: Story = { args: { forceState: 'offline' } };

export const ForceUpdateFailed: Story = { args: { forceState: 'failed' } };

export const NeverCheckedOrRecorded: Story = { args: { installedAt: null, checkedAt: null } };
