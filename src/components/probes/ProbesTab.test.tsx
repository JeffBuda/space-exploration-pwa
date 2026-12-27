import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ProbeDetailView, ProbeFleetRows } from '@/lib/probeFleetView';
import type { ProbeLaunchView } from '@/lib/probeView';
import { ProbesTab } from './ProbesTab';

const launch: ProbeLaunchView = {
  owned: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 },
  activeCount: 1,
  nextName: 'Aldrin-1',
  getLaunchError: () => null,
  getBearing: () => ({ kind: 'lane', resolved: 'N' }),
  onLaunch: vi.fn(),
};

const rows: ProbeFleetRows = {
  active: [
    {
      id: 'p2',
      name: 'Amundsen-1',
      status: 'flying',
      statusLabel: 'In flight',
      progress: '→ Vega in 2m 10s',
      counts: '2 systems · 5 bodies · 3 elements',
    },
    {
      id: 'p3',
      name: 'Cook-1',
      status: 'faulted',
      statusLabel: 'Faulted',
      progress: 'Faulted at Vega',
      counts: '0 systems · 0 bodies · 0 elements',
    },
  ],
  lost: [
    {
      id: 'p1',
      name: 'Aldrin-1',
      status: 'lost',
      statusLabel: 'Lost contact',
      progress: 'Lost at Rigel · out of range',
      counts: '4 systems · 9 bodies · 6 elements',
    },
  ],
};

const detail: ProbeDetailView = {
  id: 'p1',
  name: 'Aldrin-1',
  status: 'lost',
  statusLabel: 'Lost contact',
  facts: [
    { label: 'Class', value: 'Recon Probe Mk I' },
    { label: 'Range left', value: '8 of 40 LY' },
  ],
  counts: '2 systems · 3 bodies · 4 elements',
  findings: { systems: ['Vega', 'Rigel'], bodies: ['Vega b'], elements: ['Iron (Fe)'] },
  route: ['Sol', 'Vega', 'Rigel'],
  logs: [
    { time: 'T+6m', level: 'warn', message: 'Lost contact at Rigel: out of range.' },
    { time: 'T+0s', level: 'info', message: 'Launched Recon Probe Mk I toward E (40 LY).' },
  ],
  jumpLabel: 'Show last system on star map',
};

const noop = () => undefined;

describe('ProbesTab list', () => {
  it('lists flying probes first, then those that lost contact, one row each', () => {
    render(<ProbesTab launch={launch} rows={rows} detail={null} onSelect={noop} onJump={noop} />);
    const flying = screen.getByRole('list', { name: 'Probes in flight' });
    expect(
      within(flying)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual([expect.stringContaining('Amundsen-1'), expect.stringContaining('Cook-1')]);
    const lost = screen.getByRole('list', { name: 'Probes that lost contact' });
    expect(within(lost).getByRole('button')).toHaveTextContent('Aldrin-1');
    expect(screen.getByText('→ Vega in 2m 10s')).toBeInTheDocument();
    expect(screen.getByText('2 systems · 5 bodies · 3 elements')).toBeInTheDocument();
  });

  it('opens a probe when its row is tapped', async () => {
    const onSelect = vi.fn();
    render(
      <ProbesTab launch={launch} rows={rows} detail={null} onSelect={onSelect} onJump={noop} />
    );
    await userEvent.click(screen.getByRole('button', { name: /Cook-1/ }));
    expect(onSelect).toHaveBeenCalledWith('p3');
  });

  it('says so when no probe has been launched, and opens the launch card when one is owned', () => {
    render(
      <ProbesTab
        launch={launch}
        rows={{ active: [], lost: [] }}
        detail={null}
        onSelect={noop}
        onJump={noop}
      />
    );
    expect(screen.getByText('No probes launched yet.')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Launch heading' })).toBeInTheDocument();
  });

  it('keeps the launch card folded when no probe is owned', () => {
    const none = { ...launch, owned: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 } };
    render(<ProbesTab launch={none} rows={rows} detail={null} onSelect={noop} onJump={noop} />);
    expect(screen.queryByRole('radiogroup', { name: 'Launch heading' })).not.toBeInTheDocument();
  });
});

describe('ProbesTab detail', () => {
  it('scrolls itself to the top when it opens, so the back link is never left above the fold', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<ProbesTab launch={launch} rows={rows} detail={detail} onSelect={noop} onJump={noop} />);
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    scroll.mockRestore();
  });

  it('shows the probe, what it found, its route and its log', () => {
    render(<ProbesTab launch={launch} rows={rows} detail={detail} onSelect={noop} onJump={noop} />);
    expect(screen.getByRole('heading', { name: 'Aldrin-1' })).toBeInTheDocument();
    expect(screen.getByText('Lost contact')).toBeInTheDocument();
    expect(screen.getByText('Recon Probe Mk I')).toBeInTheDocument();
    expect(screen.getByText('Iron (Fe)')).toBeInTheDocument();
    expect(screen.getByText(/Vega, Rigel/)).toBeInTheDocument();
    const route = screen.getByRole('region', { name: 'Route' });
    expect(
      within(route)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Sol', 'Vega', 'Rigel']);
    const lines = screen.getAllByTestId('probe-log-line');
    expect(lines[0]).toHaveTextContent('Lost contact at Rigel: out of range.');
    expect(lines[1]).toHaveTextContent('Launched Recon Probe Mk I');
  });

  it('jumps to the probe on the map and goes back to the list', async () => {
    const onJump = vi.fn();
    const onSelect = vi.fn();
    render(
      <ProbesTab launch={launch} rows={rows} detail={detail} onSelect={onSelect} onJump={onJump} />
    );
    await userEvent.click(screen.getByRole('button', { name: /Show last system on star map/ }));
    expect(onJump).toHaveBeenCalledWith('p1');
    await userEvent.click(screen.getByRole('button', { name: /Probes/ }));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('admits the findings were not recorded for a probe from before they were', () => {
    render(
      <ProbesTab
        launch={launch}
        rows={rows}
        detail={{ ...detail, findings: null }}
        onSelect={noop}
        onJump={noop}
      />
    );
    expect(screen.getByText(/before findings were recorded/)).toBeInTheDocument();
    expect(screen.getByText('2 systems · 3 bodies · 4 elements')).toBeInTheDocument();
  });

  it('says so when nothing was logged', () => {
    render(
      <ProbesTab
        launch={launch}
        rows={rows}
        detail={{ ...detail, logs: [] }}
        onSelect={noop}
        onJump={noop}
      />
    );
    expect(screen.getByText('Nothing logged.')).toBeInTheDocument();
  });
});
