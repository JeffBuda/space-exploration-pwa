import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TopHudBar } from './TopHudBar';

describe('TopHudBar', () => {
  it('shows the screen title, credits, energy and regen label', () => {
    render(
      <TopHudBar systemName="Star System Hub" credits={250} energy={80} regenLabel="+1.0 EN/m" />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(bar).toHaveTextContent('Star System Hub');
    expect(screen.getByTestId('hud-credits')).toHaveTextContent('250 CR');
    expect(screen.getByTestId('hud-energy')).toHaveTextContent('80 EN');
    expect(bar).toHaveTextContent('+1.0 EN/m');
  });

  it('formats credits and energy with locale thousands separators', () => {
    render(<TopHudBar systemName="Hub" credits={1234567} energy={12345.9} />);
    expect(screen.getByTestId('hud-credits')).toHaveTextContent(`${(1234567).toLocaleString()} CR`);
    expect(screen.getByTestId('hud-energy')).toHaveTextContent(`${(12345).toLocaleString()} EN`);
  });

  it('explains each HUD value in a tooltip on hover', async () => {
    render(<TopHudBar systemName="Hub" credits={5} energy={9} regenLabel="+1.0 EN/m" />);
    await userEvent.hover(screen.getByTestId('hud-credits'));
    expect(await screen.findAllByText(/your money/)).not.toHaveLength(0);
    await userEvent.hover(screen.getByTestId('hud-energy'));
    expect(await screen.findAllByText(/fuel for hyperlane jumps/)).not.toHaveLength(0);
    await userEvent.hover(screen.getByText('+1.0 EN/m'));
    expect(await screen.findAllByText(/energy is regenerating/)).not.toHaveLength(0);
  });

  it('rounds live float energy down to whole EN and never renders a raw float', () => {
    render(<TopHudBar systemName="Traveling" credits={100} energy={45.311066666666775} />);
    const bar = screen.getByTestId('top-hud-bar');
    expect(bar).toHaveTextContent('45');
    expect(bar.textContent).not.toMatch(/d+.d{3,}/);
    expect(bar.textContent).not.toContain('45.31');
  });

  it('shows the location beside the title only when it differs', () => {
    const { rerender } = render(
      <TopHudBar systemName="Orbiting Body" locationName="Sol" credits={0} energy={0} />
    );
    expect(screen.getByText('Sol')).toBeInTheDocument();
    rerender(<TopHudBar systemName="Sol" locationName="Sol" credits={0} energy={0} />);
    expect(screen.getAllByText('Sol')).toHaveLength(1);
  });

  it('packs contracts, cargo variety and route leg into the stat row', () => {
    render(
      <TopHudBar
        systemName="Traveling Sol → Kepler"
        credits={5}
        energy={9}
        stats={{
          contractCount: 2,
          cargoElementCount: 3,
          routeLeg: { current: 2, total: 4 },
        }}
      />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(within(bar).getByLabelText('2 active contracts')).toHaveTextContent('2');
    expect(within(bar).getByLabelText('3 distinct elements in cargo')).toHaveTextContent('3');
    expect(within(bar).getByLabelText('Route leg 2 of 4')).toHaveTextContent('Leg 2/4');
  });

  it('restyles the route leg as a subtle pill like the other stat chips', () => {
    render(
      <TopHudBar
        systemName="Star System Hub"
        credits={1}
        energy={1}
        stats={{
          contractCount: 0,
          cargoElementCount: 0,
          routeLeg: { current: 1, total: 3 },
        }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    const leg = bar.getByLabelText('Route leg 1 of 3');
    const contracts = bar.getByLabelText('0 active contracts');
    expect(leg.className).toContain('bg-muted');
    expect(leg.className).not.toContain('bg-warning');
    expect(leg.className).toContain('h-6');
    expect(contracts.className).toContain('bg-muted');
  });

  it('shows Recon and Survey probe counts as subtle pills with tooltips', async () => {
    render(
      <TopHudBar
        systemName="Spaceport"
        credits={1}
        energy={1}
        stats={{ contractCount: 0, cargoElementCount: 0, probes: { recon: 2, survey: 0 } }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    expect(bar.getByTestId('hud-recon-probes')).toHaveTextContent('2');
    expect(bar.getByTestId('hud-survey-probes')).toHaveTextContent('0');
    expect(bar.getByLabelText('2 Recon Probes owned').className).toContain('bg-muted');
    await userEvent.hover(bar.getByTestId('hud-recon-probes'));
    expect((await screen.findAllByText(/Recon Probes on board/)).length).toBeGreaterThan(0);
  });

  it('hides the probe pills when the stats carry no probes', () => {
    render(
      <TopHudBar
        systemName="Spaceport"
        credits={1}
        energy={1}
        stats={{ contractCount: 0, cargoElementCount: 0 }}
      />
    );
    expect(screen.queryByTestId('hud-recon-probes')).not.toBeInTheDocument();
  });

  it('shows the route synopsis "Sol · 3 stops to Kepler" only with a route plotted', () => {
    const stats = { contractCount: 0, cargoElementCount: 0 };
    const { rerender } = render(
      <TopHudBar
        systemName="Star System Hub"
        credits={1}
        energy={1}
        stats={{
          ...stats,
          routeSynopsis: { fromName: 'Sol', stops: 3, destinationName: 'Kepler' },
        }}
      />
    );
    expect(screen.getByTestId('hud-route-synopsis')).toHaveTextContent('Sol · 3 stops to Kepler');
    rerender(
      <TopHudBar
        systemName="Star System Hub"
        credits={1}
        energy={1}
        stats={{
          ...stats,
          routeSynopsis: { fromName: 'Sol', stops: 1, destinationName: 'Kepler' },
        }}
      />
    );
    expect(screen.getByTestId('hud-route-synopsis')).toHaveTextContent('Sol · 1 stop to Kepler');
    rerender(<TopHudBar systemName="Star System Hub" credits={1} energy={1} stats={stats} />);
    expect(screen.queryByTestId('hud-route-synopsis')).not.toBeInTheDocument();
  });

  it('shows what is being mined with its percent done, and discovered/total elements', () => {
    render(
      <TopHudBar
        systemName="Mining on Kepler b"
        credits={1}
        energy={1}
        stats={{
          contractCount: 0,
          cargoElementCount: 0,
          mining: { symbol: 'Fe', name: 'Iron', percent: 42 },
          codex: { discovered: 12, total: 118 },
        }}
      />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(within(bar).getByLabelText('Mining Iron, 42% done')).toHaveTextContent('Fe 42%');
    expect(within(bar).getByLabelText('12 of 118 elements discovered')).toHaveTextContent('12/118');
  });

  it('omits the leg chip when no route is underway and always shows the counters', () => {
    render(
      <TopHudBar
        systemName="Sol"
        credits={5}
        energy={9}
        stats={{ contractCount: 0, cargoElementCount: 0 }}
      />
    );
    expect(screen.queryByLabelText(/Route leg/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('0 active contracts')).toBeInTheDocument();
  });

  it('shows "system › body" as the location when the ship is at a body', () => {
    render(
      <TopHudBar
        systemName="Landed Mining"
        locationName="Kepler"
        credits={0}
        energy={0}
        stats={{ contractCount: 0, cargoElementCount: 0, bodyName: 'Kepler b-1' }}
      />
    );
    expect(screen.getByText('Kepler › Kepler b-1')).toBeInTheDocument();
  });

  it('renders "Origin → Destination" mid-hop and omits regen when not provided', () => {
    render(
      <TopHudBar systemName="Sol" inTransit transitTargetName="Proxima" credits={1} energy={2} />
    );
    expect(screen.getByText('Sol → Proxima')).toBeInTheDocument();
    expect(screen.queryByText(/EN\/m/)).not.toBeInTheDocument();
  });
});
