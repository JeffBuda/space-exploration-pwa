import type { Meta, StoryObj } from '@storybook/react';
import { DebugLogPanel } from '@/components/layout/drawer/DebugLogPanel';
import type { DebugLogEntry } from '@/lib/debugLog';
import { noop } from '@/lib/noop';

const T0 = new Date(2026, 11, 11, 14, 32, 7, 482).getTime();

const ENTRIES: readonly DebugLogEntry[] = [
  {
    id: 1,
    timestampMs: T0,
    label: 'voice-api',
    text: 's1 start requested ctor=webkitSpeechRecognition lang=en-US',
    category: 'voice',
  },
  {
    id: 2,
    timestampMs: T0 + 300,
    label: 'voice-api',
    text: 's1 final transcript "select kepler"; submitting to chat',
    category: 'voice',
  },
  {
    id: 3,
    timestampMs: T0 + 400,
    label: 'StarBot',
    text: '"select kepler" -> SELECT_SYSTEM actions=[{"type":"SELECT_SYSTEM"}]',
    category: 'starbot',
  },
];

const meta: Meta<typeof DebugLogPanel> = {
  title: '05-System-And-Diagnostics/Debug Log Panel',
  component: DebugLogPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The Debug filter of Comms > Log: lines newest first under a category select (All logs, Voice API Web Speech trace, StarBot audit), with Clear. In the app the category select sits beside the Log type select and the Copy Logs icon copies only the selected category. Presentational; the app wires it to the live log.',
      },
    },
  },
  args: { entries: ENTRIES, onClear: noop },
};

export default meta;
type Story = StoryObj<typeof DebugLogPanel>;

export const WithEntries: Story = {};

export const Empty: Story = { args: { entries: [] } };
