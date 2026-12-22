import type { Meta, StoryObj } from '@storybook/react';
import { LogTab } from '@/components/layout/drawer/LogTab';
import type { LogEntry } from '@/components/layout/drawer/logFormat';

const entry = (
  timestamp: number,
  message: string,
  category: LogEntry['category'] = 'autopylot'
): LogEntry => ({ timestamp, phase: 'Star System → Star System', message, category });

/** AutoPylot and Probe entries as the Log words them. */
const AUTOPYLOT_AND_PROBE_ENTRIES: readonly LogEntry[] = [
  entry(1_000, 'AutoPylot activated: Starter Miner', 'autopylot'),
  entry(2_000, 'AutoPylot (Starter Miner) sent SELECT_BODY, START_OR_ADVANCE_SCAN', 'autopylot'),
  entry(3_000, 'Launched Recon Probe Mk I toward NE', 'probe'),
  entry(4_000, 'Probe charted 2 systems', 'probe'),
  entry(
    5_000,
    'Recon Probe Mk I (NE) lost contact at Kepler after mapping 2 systems (3 bodies scanned, 1 element cataloged).',
    'probe'
  ),
  entry(6_000, 'AutoPylot paused: Manual helm override', 'autopylot'),
];

const meta: Meta<typeof LogTab> = {
  title: '02-Bottom-Drawer/LogTab',
  component: LogTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof LogTab>;

export const _01_AutoPylotAndProbeEntries: Story = {
  name: '01_AutoPylotAndProbeEntries',
  args: { logEntries: [...AUTOPYLOT_AND_PROBE_ENTRIES] },
  parameters: {
    docs: {
      description: {
        story:
          'AutoPylot, Probe, and PythonVM are first-class Log views: pick “AutoPylot”, “Probe”, or “PythonVM” in the type filter to inspect script commands, probe lifecycle/retirement summaries, or live PythonVM telemetry.',
      },
    },
  },
};
