import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { ProbesTab } from '@/components/probes/ProbesTab';
import type { ProbeDetailView, ProbeFleetRows } from '@/lib/probeFleetView';
import type { ProbeLaunchView } from '@/lib/probeView';
import { noop } from '@/lib/noop';

const LANES = ['N', 'E', 'SE'];

const LAUNCH: ProbeLaunchView = {
  owned: { recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 },
  activeCount: 2,
  nextName: 'Cook-1',
  getLaunchError: () => null,
  getBearing: (_tierId, direction) =>
    LANES.includes(direction)
      ? { kind: 'lane', resolved: direction }
      : { kind: 'fallback', resolved: 'E' },
  onLaunch: noop,
};

const ROWS: ProbeFleetRows = {
  active: [
    {
      id: 'p2',
      name: 'Amundsen-1',
      status: 'flying',
      statusLabel: 'In flight',
      progress: '→ Vega in 2m 10s',
      counts: '2 systems · 5 bodies · 3 elements',
    },
    {
      id: 'p3',
      name: 'Bering-1',
      status: 'faulted',
      statusLabel: 'Faulted',
      progress: 'Faulted at Vega',
      counts: '0 systems · 0 bodies · 0 elements',
    },
  ],
  lost: [
    {
      id: 'p1',
      name: 'Aldrin-1',
      status: 'lost',
      statusLabel: 'Lost contact',
      progress: 'Lost at Rigel · out of range',
      counts: '4 systems · 9 bodies · 6 elements',
    },
  ],
};

const DETAIL: ProbeDetailView = {
  id: 'p1',
  name: 'Aldrin-1',
  status: 'lost',
  statusLabel: 'Lost contact',
  facts: [
    { label: 'Class', value: 'Recon Probe Mk I' },
    { label: 'Launched from', value: 'Sol · T+0s' },
    { label: 'Heading', value: 'E (flew NE)' },
    { label: 'Range left', value: '8 of 40 LY' },
    { label: 'Lost contact', value: 'Rigel · out of range · T+6m' },
  ],
  counts: '2 systems · 3 bodies · 4 elements',
  findings: {
    systems: ['Vega', 'Rigel'],
    bodies: ['Vega b', 'Rigel a'],
    elements: ['Iron (Fe)', 'Copper (Cu)'],
  },
  route: ['Sol', 'Vega', 'Rigel'],
  logs: [
    { time: 'T+6m', level: 'warn', message: 'Lost contact at Rigel: out of range.' },
    { time: 'T+3m', level: 'info', message: 'Arrived at Vega.' },
    { time: 'T+0s', level: 'info', message: 'Launched Recon Probe Mk I toward E (40 LY).' },
  ],
  jumpLabel: 'Show last system on star map',
};

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto h-dvh w-full max-w-[390px] overflow-y-auto border border-border bg-background">
      {children}
    </div>
  );
}

function Flow({ rows }: { rows: ProbeFleetRows }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Phone>
      <ProbesTab
        launch={LAUNCH}
        rows={rows}
        detail={open === null ? null : DETAIL}
        onSelect={setOpen}
        onJump={noop}
      />
    </Phone>
  );
}

const meta: Meta = {
  title: '02-Bottom-Drawer/Probes tab',
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Comms ▸ **Probes**: a collapsible launch card with a compass pad, then one row per probe (in flight first, then **Lost contact**). Tap a row for that probe’s logs, findings and a jump to it on the star map.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

export const List: Story = { name: 'Probe list', render: () => <Flow rows={ROWS} /> };

export const Empty: Story = {
  name: 'No probes launched yet',
  render: () => <Flow rows={{ active: [], lost: [] }} />,
};
