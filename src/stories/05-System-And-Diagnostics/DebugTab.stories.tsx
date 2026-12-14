import type { Meta, StoryObj } from '@storybook/react';
import { logStorage } from '@/lib/logStorage';
import { DebugTab } from '@/components/layout/drawer/DebugTab';

// Seed the shared log storage with a few representative transitions.
logStorage.resetBaseline({
  gamePhase: 'SPACEPORT_WELCOME',
  credits: 100,
  currentLocationId: 'sol',
});
logStorage.appendEntry({
  seq: 1,
  timestampMs: 1000,
  action: { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 } },
  fromPhase: 'STAR_SYSTEM_HUB',
  toPhase: 'IN_TRANSIT',
  stateDiff: {
    currentEnergy: { prev: 100, next: 95 },
    activeHop: {
      prev: null,
      next: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 60, energyCost: 5 },
    },
  },
});
logStorage.appendEntry({
  seq: 2,
  timestampMs: 61000,
  action: { type: 'TICK_TRANSIT', payload: { seconds: 60, destinationHasSpaceport: true } },
  fromPhase: 'IN_TRANSIT',
  toPhase: 'SPACEPORT_WELCOME',
  stateDiff: {
    currentLocationId: { prev: 'sol', next: 'proxima' },
    activeHop: { prev: { remainingSeconds: 60 }, next: null },
  },
});
logStorage.appendEntry({
  seq: 3,
  timestampMs: 62000,
  action: {
    type: 'EXECUTE_TRADE',
    payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: 10, atomicNumber: 26 },
  },
  fromPhase: 'SPACEPORT_WELCOME',
  toPhase: 'SPACEPORT_MARKET',
  stateDiff: {
    credits: { prev: 100, next: 70 },
    cargo: { prev: { units: 0, keys: [] }, next: { units: 3, keys: ['Fe'] } },
  },
});

const meta: Meta<typeof DebugTab> = {
  title: '05-System-And-Diagnostics/DebugTab',
  component: DebugTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
  },
};

export default meta;
type Story = StoryObj<typeof DebugTab>;

export const Default: Story = {
  name: 'Default',
  args: {
    showWipFeatures: false,
    onToggleShowWipFeatures: () => {},
  },
};

export const StressContent: Story = {
  name: 'Stress content (large values, long titles)',
  args: {
    showWipFeatures: true,
    credits: 999999999,
    energy: 100,
    maxEnergy: 100,
    minigameDebug: {
      games: [
        {
          kind: 'MINING_PROBE_LANDER',
          title: 'Mining Probe Lander with a deliberately long title',
          tuned: true,
          params: [
            {
              id: 'gravityPercent',
              label: 'Gravity',
              unit: '%',
              min: 50,
              max: 300,
              default: 100,
              value: 300,
              effect: 'Higher pulls the probe down harder.',
            },
          ],
        },
      ],
      onSetParam: () => {},
      onStart: () => {},
      onReset: () => {},
      prepareExport: () => Promise.resolve(new File(['{}'], 'minigame-stress.json')),
    },
  },
};

export const WithMinigames: Story = {
  name: 'With minigame tuning',
  args: {
    showWipFeatures: false,
    minigameDebug: {
      games: [
        {
          kind: 'MINING_PROBE_LANDER',
          title: 'Mining Probe Lander',
          tuned: true,
          params: [
            {
              id: 'gravityPercent',
              label: 'Gravity',
              unit: '%',
              min: 50,
              max: 300,
              default: 100,
              value: 150,
              effect: 'Higher pulls the probe down harder.',
            },
          ],
        },
        {
          kind: 'SIGNAL_JAMMER',
          title: 'Pirate Ambush',
          tuned: false,
          params: [
            {
              id: 'tolerancePercent',
              label: 'Tolerance',
              unit: '%',
              min: 1,
              max: 50,
              default: 10,
              value: 10,
              effect: 'Higher locks on a looser match.',
            },
          ],
        },
      ],
      onSetParam: () => {},
      onStart: () => {},
      onReset: () => {},
      prepareExport: () => Promise.resolve(new File(['{}'], 'minigame-story.json')),
    },
  },
};
