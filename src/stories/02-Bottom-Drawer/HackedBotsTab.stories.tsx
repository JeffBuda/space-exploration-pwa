import type { Meta, StoryObj } from '@storybook/react';
import { HackedBotsTab } from '@/components/layout/drawer/HackedBotsTab';
import type { HackBotFaultDump, LocatedHackBot } from '@/engine/hackBot.types';
import { locatedTestBot } from '@/test/hackBotFixtures';
import { noop } from '@/lib/noop';

const PLACES: Readonly<Record<string, string>> = {
  'sol-earth-port': 'Sol Earth Port',
  'alpha-ring-port': 'a port you have not mapped',
};

const SCRIPT_FAULT: HackBotFaultDump = {
  line: 12,
  trace: 'NameError: name "target" is not defined',
  memorySnapshot: {},
  capturedAtMs: 0,
};

const REFUSED: HackBotFaultDump = {
  line: 0,
  trace: 'CommandRejected: The hold has room for 40, so it cannot buy 60.',
  memorySnapshot: {},
  capturedAtMs: 0,
};

const bot = (overrides: Partial<LocatedHackBot>): LocatedHackBot => locatedTestBot(overrides);

const RUNNING = bot({
  id: 'bot-1',
  name: 'Freighter Bot 1',
  settlement: 'skim',
  cargo: { symbol: 'Fe', qty: 12, costCredits: 120 },
  earnedCredits: 340,
});

const IN_FLIGHT = bot({
  id: 'bot-2',
  name: 'Freighter Bot 2',
  settlement: 'player',
  leg: { toNodeId: 'alpha-ring-port', arriveAtSeconds: 900 },
  earnedCredits: 75,
});

const PAUSED = bot({ id: 'bot-3', name: 'Freighter Bot 3', status: 'IDLE' });

const SCRIPT_FAULTED = bot({
  id: 'bot-4',
  name: 'Freighter Bot 4',
  status: 'FAULT',
  lastFaultDump: SCRIPT_FAULT,
});

const REFUSED_FAULTED = bot({
  id: 'bot-5',
  name: 'Freighter Bot 5',
  status: 'FAULT',
  lastFaultDump: REFUSED,
});

const meta: Meta<typeof HackedBotsTab> = {
  title: '02-Bottom-Drawer/HackedBotsTab',
  component: HackedBotsTab,
  tags: ['autodocs'],
  parameters: { layout: 'padded', viewport: { defaultViewport: 'iphone15' } },
  args: {
    bots: [RUNNING],
    placeLabel: (nodeId: string) => PLACES[nodeId] ?? nodeId,
    onOpenEditor: noop,
    onCopySourceToNote: noop,
    onSetSettlement: noop,
    onPause: noop,
    onResume: noop,
  },
};

export default meta;
type Story = StoryObj<typeof HackedBotsTab>;

export const Empty: Story = { args: { bots: [bot({ hijacked: false })] } };

export const RunningAndSkimming: Story = {};

export const InFlightOnYourAccount: Story = { args: { bots: [IN_FLIGHT] } };

export const Paused: Story = { args: { bots: [PAUSED] } };

export const FaultedByTheScript: Story = {
  name: 'Faulted by the script (Line N)',
  args: { bots: [SCRIPT_FAULTED] },
};

export const FaultedByARefusedCommand: Story = {
  name: 'Faulted by a refused command (no line)',
  args: { bots: [REFUSED_FAULTED] },
};

export const WholeFleet: Story = {
  args: { bots: [RUNNING, IN_FLIGHT, PAUSED, SCRIPT_FAULTED, REFUSED_FAULTED] },
};
