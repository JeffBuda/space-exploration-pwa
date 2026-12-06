import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Screen } from '@/components/layout/Screen';
import { ProbeBay } from '@/components/probes/ProbeBay';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import {
  formatProbeNotice,
  getLaunchError,
  type ProbeInventory,
  type ProbeLaunchView,
} from '@/lib/probeView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { RetiredProbeNotice } from '@/engine/probe.types';

const WORLD = { ...createInitialGameState('sol-prime-001'), gamePhase: 'STAR_SYSTEM_HUB' as const };

const NOTICE: RetiredProbeNotice = {
  id: 'retired-demo',
  tierId: 'survey',
  direction: 'NE',
  systemsRevealedCount: 4,
  lastSystemId: 'demo',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

function BayDemo({ credits, owned }: { credits: number; owned: ProbeInventory }) {
  const [bought, setBought] = useState(owned);
  return (
    <div className="p-4">
      <ProbeBay
        credits={credits}
        owned={bought}
        onBuy={(tierId) => setBought((b) => ({ ...b, [tierId]: b[tierId] + 1 }))}
      />
    </div>
  );
}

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
      helpText="Star system. Tap a body to orbit and scan it. Open Star Chart to plot a route."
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
          'Spaceport **Probe Bay** (buy Recon / Survey probes), the **Launch Probe** control (tier + 8-way compass heading), and the dismissible **probe report** shown in the contextual help slot when a probe loses contact.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const ProbeBayAffordable: Story = {
  name: 'Probe Bay — can afford both',
  render: () => <BayDemo credits={500} owned={{ recon: 1, survey: 0 }} />,
};

export const ProbeBayBroke: Story = {
  name: 'Probe Bay — cannot afford Survey',
  render: () => <BayDemo credits={60} owned={{ recon: 0, survey: 0 }} />,
};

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
