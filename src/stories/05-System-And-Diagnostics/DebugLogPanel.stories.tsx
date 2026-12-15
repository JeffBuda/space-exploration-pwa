import type { Meta, StoryObj } from '@storybook/react';
import { DebugLogPanel } from '@/components/layout/drawer/DebugLogPanel';
import type { DebugLogEntry } from '@/lib/debugLog';
import { noop } from '@/lib/noop';

const T0 = new Date(2026, 11, 11, 14, 32, 7, 482).getTime();

const SNAPSHOT =
  'vv 393x461.67 t=382.33 l=0 pt=382.33 pl=0 s=1 | inner 393x852 outerH=852 client 393x852 | ' +
  'scroll y=0 x=0 se=0 body=0 | html 0..852 body 0..852 root 0..852 main 0..852 | ' +
  'screen 393x852 avail=852 dpr=3 | dvh=852 svh=852 lvh=852 fixedBottom=852 | safe t=59 b=34 | ' +
  'focus=INPUT:text kb=1 | gap visual=-8.33 inner=0 screen=382.33';

const ENTRIES: readonly DebugLogEntry[] = [
  {
    id: 1,
    timestampMs: T0,
    label: 'session',
    text: 'ua=iPhone standalone=true',
    category: 'render',
  },
  { id: 2, timestampMs: T0 + 3100, label: 'focusin INPUT', text: SNAPSHOT, category: 'render' },
  { id: 3, timestampMs: T0 + 3290, label: 'vv.resize', text: SNAPSHOT, category: 'render' },
  { id: 4, timestampMs: T0 + 3310, label: 'vv.scroll', text: SNAPSHOT, category: 'render' },
  { id: 5, timestampMs: T0 + 9000, label: '+350ms', text: SNAPSHOT, category: 'render' },
  {
    id: 6,
    timestampMs: T0 + 9500,
    label: 'voice-api',
    text: 's1 start requested ctor=webkitSpeechRecognition lang=en-US',
    category: 'voice',
  },
  {
    id: 7,
    timestampMs: T0 + 9800,
    label: 'voice-api',
    text: 's1 final transcript "select kepler"; submitting to chat',
    category: 'voice',
  },
  {
    id: 8,
    timestampMs: T0 + 9900,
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
          'The Debug filter of Comms > Log: lines newest first under a category select (All logs, Render viewport trace, Voice API Web Speech trace, StarBot audit), with Mark now and Clear. In the app the category select sits beside the Log type select and the Copy Logs icon copies only the selected category. Presentational; the app wires it to the live log.',
      },
    },
  },
  args: { entries: ENTRIES, onMark: noop, onClear: noop },
};

export default meta;
type Story = StoryObj<typeof DebugLogPanel>;

export const WithTrace: Story = {};

export const Empty: Story = { args: { entries: [] } };
