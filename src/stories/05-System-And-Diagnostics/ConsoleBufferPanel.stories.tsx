import type { Meta, StoryObj } from '@storybook/react';
import { ConsoleBufferPanel } from '@/components/layout/drawer/ConsoleBufferPanel';
import type { ConsoleBufferEntry } from '@/lib/consoleBuffer';
import { noop } from '@/lib/noop';

const T0 = new Date(2026, 11, 14, 14, 32, 7, 482).getTime();

const ENTRIES: readonly ConsoleBufferEntry[] = [
  { id: 1, timestampMs: T0, level: 'log', message: '"booted"', detail: null },
  { id: 2, timestampMs: T0 + 100, level: 'warn', message: '"careful"', detail: null },
  {
    id: 3,
    timestampMs: T0 + 200,
    level: 'error',
    message: '"failed" Error: boom',
    detail: 'Error: boom\n    at somewhere (app.js:1:1)',
  },
  {
    id: 4,
    timestampMs: T0 + 300,
    level: 'unhandled',
    message: 'Uncaught TypeError: x (at app.js:1:1)',
    detail: 'TypeError: x\n    at elsewhere (app.js:1:1)',
  },
];

const meta: Meta<typeof ConsoleBufferPanel> = {
  title: '05-System-And-Diagnostics/Console Buffer Panel',
  component: ConsoleBufferPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The in-app capture of the browser console and uncaught runtime errors (Debug > Console / Errors): level-filtered, newest first, with expandable stack detail, Copy Console & Errors (synchronous, iOS-safe) and Clear. Presentational; the app wires it to the live buffer installed in main.tsx.',
      },
    },
  },
  args: { entries: ENTRIES, onClear: noop },
};

export default meta;
type Story = StoryObj<typeof ConsoleBufferPanel>;

export const WithEntries: Story = {};

export const Empty: Story = { args: { entries: [] } };
