import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Screen } from '@/components/layout/Screen';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import { probeNameFor } from '@/engine/probeNames';
import {
  formatProbeNotice,
  getBearingPreview,
  getLaunchError,
  type ProbeInventory,
  type ProbeLaunchView,
} from '@/lib/probeView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { RetiredProbeNotice } from '@/engine/probe.types';

const WORLD = { ...createInitialGameState('sol-prime-001'), gamePhase: 'STAR_SYSTEM_HUB' as const };

const NOTICE: RetiredProbeNotice = {
  id: 'retired-demo',
  tierId: 'recon_mk2',
  direction: 'NE',
  systemsRevealedCount: 4,
  bodiesScannedCount: 9,
  elementsCatalogedCount: 6,
  lastSystemId: 'demo',
  lastSystemName: 'Kepler',
  reason: 'out_of_range',
};

function LaunchDemo({ owned }: { owned: ProbeInventory }) {
  const state = { ...WORLD, probes: owned };
  const view: ProbeLaunchView = {
    owned,
    activeCount: 0,
    nextName: probeNameFor(state.nextNpcSeqId),
    getLaunchError: (tierId, direction) => getLaunchError(state, tierId, direction),
    getBearing: (tierId, direction) => getBearingPreview(state, tierId, direction),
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
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The **Launch Probe** control (tier + a compass pad that points each heading the way it flies), and the dismissible **probe report** shown in the contextual help slot when a probe loses contact.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const LaunchWithProbes: Story = {
  name: 'Launch Probe — probes on board',
  render: () => <LaunchDemo owned={{ recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 }} />,
};

export const LaunchWithoutProbes: Story = {
  name: 'Launch Probe — none owned (Buy at Spaceport)',
  render: () => <LaunchDemo owned={{ recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 }} />,
};

export const RetiredProbeReport: Story = {
  name: 'Probe report in the help slot (X dismisses)',
  render: () => <ReportDemo />,
};
