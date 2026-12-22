import type { Meta, StoryObj } from '@storybook/react';
import { DronesTab } from '@/components/layout/drawer/DronesTab';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveProbe } from '@/engine/probe.types';
import { RECON_PROBE_STARTER_SOURCE } from '@/lib/pybotLibrary';

const baseState = createInitialGameState('storybook-drones');

const SAMPLE_PROBES: readonly ActiveProbe[] = [
  {
    id: 'probe-1-recon_mk1-NE',
    seqId: 1,
    tierId: 'recon_mk1',
    direction: 'N',
    resolvedDirection: 'NE',
    status: 'traveling',
    originNodeId: 'sol',
    currentNodeId: 'sol',
    legToNodeId: baseState.revealedNodeIds[1] ?? 'sol',
    legEdgeId: baseState.universeEdges[0]?.id ?? 'edge-0',
    legDistanceLY: 12,
    legRemainingSeconds: 95,
    remainingRangeLY: 34,
    maxRangeLY: 40,
    visitedNodeIds: ['sol'],
    discoveredCount: 2,
    bodiesScannedCount: 4,
    elementsCatalogedCount: 2,
    turnIndex: 3,
    scriptName: 'Recon Probe Default',
    source: RECON_PROBE_STARTER_SOURCE,
    lastVerifiedSnapshot: RECON_PROBE_STARTER_SOURCE,
    memory: { visited: 2, mode: 'sweep' },
    rng: { words: [], index: 0 },
    fault: null,
    logs: [
      { atSeconds: 10, level: 'info', message: 'Launched Recon Probe Mk I toward N (40 LY).' },
      { atSeconds: 45, level: 'info', message: 'Scanned Sol sector (34 LY left).' },
    ],
  },
  {
    id: 'probe-2-recon_mk2-E',
    seqId: 2,
    tierId: 'recon_mk2',
    direction: 'E',
    resolvedDirection: 'E',
    status: 'faulted',
    originNodeId: 'sol',
    currentNodeId: 'sol',
    legToNodeId: baseState.revealedNodeIds[2] ?? 'sol',
    legEdgeId: baseState.universeEdges[1]?.id ?? 'edge-1',
    legDistanceLY: 18,
    legRemainingSeconds: 180,
    remainingRangeLY: 58,
    maxRangeLY: 65,
    visitedNodeIds: ['sol'],
    discoveredCount: 1,
    bodiesScannedCount: 2,
    elementsCatalogedCount: 0,
    turnIndex: 2,
    scriptName: 'East Survey',
    source: 'def main():\n    return None\n',
    lastVerifiedSnapshot: RECON_PROBE_STARTER_SOURCE,
    memory: { bearing: 'E' },
    rng: { words: [], index: 0 },
    fault: {
      kind: 'ValueError',
      line: 2,
      col: 5,
      message: 'Unrecognized bearing',
      stack: [],
      memoryKeys: [],
    },
    logs: [{ atSeconds: 22, level: 'error', message: 'Fault: ValueError on line 2.' }],
  },
];

const meta: Meta<typeof DronesTab> = {
  title: '02-Bottom-Drawer/DronesTab',
  component: DronesTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof DronesTab>;

export const _01_ActiveAndFaultedFleet: Story = {
  name: '01_ActiveAndFaultedFleet',
  args: {
    state: {
      ...baseState,
      probes: { recon_mk1: 2, recon_mk2: 1, recon_mk3: 0 },
      activeProbes: SAMPLE_PROBES,
    },
    onUpdateProbeScript: () => undefined,
    onClearProbeFault: () => undefined,
  },
};

export const _02_EmptyFleet: Story = {
  name: '02_EmptyFleet',
  args: {
    state: {
      ...baseState,
      probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
      activeProbes: [],
    },
    onUpdateProbeScript: () => undefined,
    onClearProbeFault: () => undefined,
  },
};
