import type { Meta, StoryObj } from '@storybook/react';
import { formatDiagnosticBundle, type StateTransitionLogEntry } from '@/engine/stateLogger';
import { copyTextSyncSafe, logStorage } from '@/lib/logStorage';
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
    viewport: { defaultViewport: 'iphone14' },
  },
};

export default meta;
type Story = StoryObj<typeof DebugTab>;

export const Default: Story = {
  name: 'Default',
  args: {
    debug: {
      getLogSnapshotSync: () => logStorage.getLogSnapshotSync(),
      copyLogs: () => {
        const snapshot = logStorage.getLogSnapshotSync();
        copyTextSyncSafe(
          formatDiagnosticBundle({
            entries: snapshot.entries as unknown as StateTransitionLogEntry[],
            errors: snapshot.errors,
            initialSnapshot: snapshot.initialSnapshot,
            currentState: { gamePhase: 'SPACEPORT_MARKET', currentLocationId: 'proxima' },
            appVersion: '1.0.0',
            userAgent: 'storybook',
            isStandalone: true,
            mode: 'logs',
          })
        );
      },
      copyError: () => {
        copyTextSyncSafe('No captured errors in this demo.');
      },
    },
  },
};
