import type { Meta, StoryObj } from '@storybook/react';
import { LogTab } from '@/components/layout/drawer/LogTab';
import type { LogEntry } from '@/components/layout/drawer/logFormat';

const entry = (
  timestamp: number,
  message: string,
  category: LogEntry['category'] = 'autobot'
): LogEntry => ({ timestamp, phase: 'Star System → Star System', message, category });

/** AutoBot steps as the Log words them: the exact action, its target, the reason and telemetry. */
const AUTOBOT_ENTRIES: readonly LogEntry[] = [
  entry(
    1_000,
    'Charter started: survey systems, 3 systems, keeping 20 EN in reserve (Sol · 86 EN · 95 CR)'
  ),
  entry(2_000, 'Standing orders: keep 25 EN in reserve, planets only (Sol · 86 EN · 95 CR)'),
  entry(3_000, 'Sent SELECT_BODY → Earth: Orbiting Earth (Sol · 86 EN · 95 CR)'),
  entry(4_000, 'Sent START_OR_ADVANCE_SCAN → Earth: Scanning Earth (Sol · 86 EN · 95 CR)'),
  entry(5_000, 'Sent BACK_TO_SYSTEM → Earth: Earth scanned (Sol · 86 EN · 95 CR)'),
  entry(6_000, 'Holding: Charging solar energy to maintain reserve (Sol · 86 EN · 95 CR)'),
  entry(7_000, 'Sent ENGAGE_WARP → Vega: Warping to Vega (Sol · 86 EN · 95 CR)'),
  entry(8_000, 'Mode → PAUSED: Manual helm required in current phase (Vega · 40 EN · 90 CR)'),
];

const meta: Meta<typeof LogTab> = {
  title: '02-Bottom-Drawer/LogTab',
  component: LogTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof LogTab>;

export const _01_AutobotEntries: Story = {
  name: '01_AutobotEntries',
  args: { logEntries: [...AUTOBOT_ENTRIES] },
  parameters: {
    docs: {
      description: {
        story:
          'AutoBot is a first-class Log category: pick “AutoBot” in the type filter to see only the charter’s steps. Each line names the exact game action sent and its target, the decision reason, and the ship’s place, energy and credits at that moment. Repeated holds with the same reason collapse to one line.',
      },
    },
  },
};
