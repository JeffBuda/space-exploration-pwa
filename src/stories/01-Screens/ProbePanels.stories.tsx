import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Screen } from '@/components/layout/Screen';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import {
  formatProbeNotice,
  getLaunchError,
  type ProbeInventory,
  type ProbeLaunchView,
} from '@/lib/probeView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { RetiredProbeNotice } from '@/engine/probe.types';
import { ADV_LARGE_COUNT, ADV_LONG_SYSTEM_NAME } from '@/stories/adversarialContent';

const WORLD = { ...createInitialGameState('sol-prime-001'), gamePhase: 'STAR_SYSTEM_HUB' as const };

const NOTICE: RetiredProbeNotice = {
  id: 'retired-demo',
  tierId: 'survey',
  direction: 'NE',
  systemsRevealedCount: 118,
  lastSystemId: 'demo',
  lastSystemName: ADV_LONG_SYSTEM_NAME,
  reason: 'out_of_range',
};

function LaunchDemo({ owned }: { owned: ProbeInventory }) {
  const state = { ...WORLD, probes: owned };
  const view: ProbeLaunchView = {
    owned,
    activeCount: 0,
    getLaunchError: (tierId, direction) => getLaunchError(state, tierId, direction),
    onLaunch: () => {},
  };
  return (
    <div className="p-4">
      <ProbeLaunchPanel {...view} />
    </div>
  );
}

function ReportDemo() {
  const [dismissed, setDismissed] = useState(false);
  return (
    <Screen
      hudTitle="Star System Hub"
      systemName="Sol"
      credits={120}
      energy={80}
      nextStrip={{ title: 'Scan Cantor b', detail: 'New: Fe, Ni' }}
      helpAlert={
        dismissed
          ? undefined
          : {
              variant: 'probe',
              message: formatProbeNotice(NOTICE),
              onDismiss: () => setDismissed(true),
            }
      }
    >
      <p className="p-4 text-sm text-muted-foreground">
        Dismiss the probe report with the X to bring back the normal help text.
      </p>
    </Screen>
  );
}

const meta: Meta = {
  title: '01-Screens/Unmanned Probes',
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          'The **Launch Probe** control (tier + 8-way compass heading), and the dismissible **probe report** shown in the contextual help slot when a probe loses contact.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const LaunchWithProbes: Story = {
  name: 'Launch Probe — probes on board',
  render: () => <LaunchDemo owned={{ recon: 2, survey: 1 }} />,
};

export const LaunchWithoutProbes: Story = {
  name: 'Launch Probe — none owned (Buy at Spaceport)',
  render: () => <LaunchDemo owned={{ recon: 0, survey: 0 }} />,
};

export const RetiredProbeReport: Story = {
  name: 'Probe report in the help slot (X dismisses)',
  render: () => <ReportDemo />,
};

export const AdversarialContent: Story = {
  name: 'AdversarialContent — nine-digit probe counts',
  render: () => <LaunchDemo owned={{ recon: ADV_LARGE_COUNT, survey: ADV_LARGE_COUNT }} />,
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): nine-digit owned counts on both probe tiers at the longest system name. Counts stay inside their panel rows and launch controls keep the 44px floor. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
