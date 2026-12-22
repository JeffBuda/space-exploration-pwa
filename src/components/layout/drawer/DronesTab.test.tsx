import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveProbe } from '@/engine/probe.types';
import { RECON_PROBE_STARTER_SOURCE } from '@/lib/pybotLibrary';
import { DronesTab, type DronesTabProps } from './DronesTab';

function makeProbe(overrides: Partial<ActiveProbe> & { readonly id: string }): ActiveProbe {
  return {
    seqId: 1,
    tierId: 'recon_mk1',
    direction: 'N',
    resolvedDirection: 'N',
    status: 'traveling',
    originNodeId: 'sol',
    currentNodeId: 'sol',
    legToNodeId: 'n1',
    legEdgeId: 'e1',
    legDistanceLY: 10,
    legRemainingSeconds: 100,
    remainingRangeLY: 35,
    maxRangeLY: 40,
    visitedNodeIds: ['sol'],
    discoveredCount: 2,
    bodiesScannedCount: 4,
    elementsCatalogedCount: 1,
    turnIndex: 3,
    scriptName: 'Recon Default',
    source: RECON_PROBE_STARTER_SOURCE,
    lastVerifiedSnapshot: RECON_PROBE_STARTER_SOURCE,
    memory: { hop: 2 },
    rng: { words: [], index: 0 },
    fault: null,
    logs: [{ atSeconds: 12, level: 'info', message: `Log from ${overrides.id}` }],
    ...overrides,
  };
}

function makeProps(overrides: Partial<DronesTabProps> = {}): DronesTabProps {
  const base = createInitialGameState('drones-test');
  const probeActive = makeProbe({
    id: 'probe-1-recon_mk1-N',
    status: 'active',
    direction: 'N',
    resolvedDirection: 'NE',
    logs: [
      { atSeconds: 10, level: 'info', message: 'ALPHA_ONLY_LOG' },
      { atSeconds: 20, level: 'warn', message: 'ALPHA_WARN_LOG' },
    ],
  });
  const probeTraveling = makeProbe({
    id: 'probe-2-recon_mk2-E',
    seqId: 2,
    tierId: 'recon_mk2',
    status: 'traveling',
    direction: 'E',
    resolvedDirection: 'E',
    maxRangeLY: 65,
    remainingRangeLY: 50,
    logs: [{ atSeconds: 30, level: 'info', message: 'BETA_ONLY_LOG' }],
  });
  const probeFaulted = makeProbe({
    id: 'probe-3-recon_mk3-S',
    seqId: 3,
    tierId: 'recon_mk3',
    status: 'faulted',
    direction: 'S',
    resolvedDirection: 'S',
    maxRangeLY: 100,
    remainingRangeLY: 80,
    fault: {
      kind: 'ValueError',
      line: 5,
      col: 1,
      message: 'bad bearing',
      stack: [],
      memoryKeys: [],
    },
    logs: [{ atSeconds: 40, level: 'error', message: 'GAMMA_FAULT_LOG' }],
  });
  return {
    state: {
      ...base,
      probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 1 },
      activeProbes: [probeActive, probeTraveling, probeFaulted],
    },
    onUpdateProbeScript: vi.fn(),
    onClearProbeFault: vi.fn(),
    ...overrides,
  };
}

describe('DronesTab', () => {
  it('defaults to Active filter (active + traveling), and filters by Traveling, At port, Faulted, and All', () => {
    render(<DronesTab {...makeProps()} />);
    expect(screen.getByTestId('drones-tab')).toBeInTheDocument();

    // Default Active shows active + traveling, excludes faulted and at-port inventory
    expect(screen.getByTestId('drone-row-probe-1-recon_mk1-N')).toBeInTheDocument();
    expect(screen.getByTestId('drone-row-probe-2-recon_mk2-E')).toBeInTheDocument();
    expect(screen.queryByTestId('drone-row-probe-3-recon_mk3-S')).not.toBeInTheDocument();
    expect(screen.queryByTestId('drones-at-port-list')).not.toBeInTheDocument();

    const select = screen.getByLabelText('Filter drones by state');

    // Traveling
    fireEvent.change(select, { target: { value: 'traveling' } });
    expect(screen.queryByTestId('drone-row-probe-1-recon_mk1-N')).not.toBeInTheDocument();
    expect(screen.getByTestId('drone-row-probe-2-recon_mk2-E')).toBeInTheDocument();

    // At port
    fireEvent.change(select, { target: { value: 'at_port' } });
    const atPort = screen.getByTestId('drones-at-port-list');
    expect(atPort).toHaveTextContent('Recon Probe Mk I');
    expect(atPort).toHaveTextContent('At port ×2');
    expect(atPort).toHaveTextContent('Recon Probe Mk III');
    expect(atPort).toHaveTextContent('At port ×1');
    expect(within(atPort).queryByText('Recon Probe Mk II')).not.toBeInTheDocument();

    // Faulted
    fireEvent.change(select, { target: { value: 'faulted' } });
    expect(screen.getByTestId('drone-row-probe-3-recon_mk3-S')).toBeInTheDocument();
    expect(screen.queryByTestId('drone-row-probe-1-recon_mk1-N')).not.toBeInTheDocument();

    // All shows every deployed probe plus at-port inventory
    fireEvent.change(select, { target: { value: 'all' } });
    expect(screen.getByTestId('drone-row-probe-1-recon_mk1-N')).toBeInTheDocument();
    expect(screen.getByTestId('drone-row-probe-2-recon_mk2-E')).toBeInTheDocument();
    expect(screen.getByTestId('drone-row-probe-3-recon_mk3-S')).toBeInTheDocument();
    expect(screen.getByTestId('drones-at-port-list')).toBeInTheDocument();
  });

  it('opens probe detail pane showing bearing fallback, metadata, and strictly that probe’s own logs', () => {
    render(<DronesTab {...makeProps()} />);
    fireEvent.click(screen.getByTestId('drone-row-probe-1-recon_mk1-N'));

    const detail = screen.getByTestId('probe-detail-pane');
    expect(detail).toHaveTextContent('Heading: N (fallback NE)');
    expect(detail).toHaveTextContent('Systems: 2');
    expect(detail).toHaveTextContent('Bodies: 4 · Elements: 1');

    const logs = screen.getByTestId('probe-detail-logs');
    expect(logs).toHaveTextContent('ALPHA_ONLY_LOG');
    expect(logs).toHaveTextContent('ALPHA_WARN_LOG');
    expect(logs).not.toHaveTextContent('BETA_ONLY_LOG');
    expect(logs).not.toHaveTextContent('GAMMA_FAULT_LOG');

    fireEvent.click(within(detail).getByRole('button', { name: 'Back to Drones' }));
    expect(screen.getByTestId('drones-tab')).toBeInTheDocument();
  });

  it('supports Clear Fault and Apply Patch on a faulted probe with drifted source', () => {
    const onClearProbeFault = vi.fn();
    const onUpdateProbeScript = vi.fn();
    const props = makeProps({ onClearProbeFault, onUpdateProbeScript });
    const updatedProbes = props.state.activeProbes.map((probe) =>
      probe.id === 'probe-3-recon_mk3-S'
        ? {
            ...probe,
            source: 'def main():\n    return None\n',
            lastVerifiedSnapshot: 'def main():\n    x = 0\n    return None\n',
          }
        : probe
    );
    render(<DronesTab {...props} state={{ ...props.state, activeProbes: updatedProbes }} />);

    fireEvent.change(screen.getByLabelText('Filter drones by state'), {
      target: { value: 'faulted' },
    });
    fireEvent.click(screen.getByTestId('drone-row-probe-3-recon_mk3-S'));

    expect(screen.getByTestId('probe-detail-status')).toHaveTextContent('Faulted');
    expect(screen.getByTestId('probe-detail-logs')).toHaveTextContent('GAMMA_FAULT_LOG');
    expect(screen.getByTestId('probe-detail-logs')).not.toHaveTextContent('ALPHA_ONLY_LOG');

    fireEvent.click(screen.getByRole('button', { name: 'Clear Fault' }));
    expect(onClearProbeFault).toHaveBeenCalledWith('probe-3-recon_mk3-S');

    fireEvent.click(screen.getByRole('button', { name: 'Apply Patch' }));
    expect(onUpdateProbeScript).toHaveBeenCalledWith({
      probeId: 'probe-3-recon_mk3-S',
      scriptName: 'Recon Default',
      source: 'def main():\n    return None\n',
      lastVerifiedSnapshot: 'def main():\n    return None\n',
    });
  });

  it('renders clean empty states when no probes are deployed or at port', () => {
    const base = createInitialGameState('empty-drones');
    render(
      <DronesTab
        state={{ ...base, probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 }, activeProbes: [] }}
        onUpdateProbeScript={vi.fn()}
        onClearProbeFault={vi.fn()}
      />
    );
    expect(screen.getByText('No probes match this filter.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter drones by state'), {
      target: { value: 'at_port' },
    });
    expect(screen.getByText(/No probes at port/)).toBeInTheDocument();
  });
});
