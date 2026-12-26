import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import { TopHudBar } from './TopHudBar';

describe('TopHudBar', () => {
  it('shows the screen title, credits and energy', () => {
    render(<TopHudBar systemName="Star System Hub" credits={250} energy={80} />);
    const bar = screen.getByTestId('top-hud-bar');
    expect(bar).toHaveTextContent('Star System Hub');
    expect(screen.getByTestId('hud-credits')).toHaveTextContent('250 CR');
    expect(screen.getByTestId('hud-credits')).toHaveAttribute('data-ux-critical');
    expect(screen.getByTestId('hud-energy')).toHaveTextContent('80 EN');
    expect(screen.getByTestId('hud-energy')).toHaveAttribute('data-ux-critical');
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('data-ux-critical');
  });

  it('formats credits and energy with locale thousands separators', () => {
    render(<TopHudBar systemName="Hub" credits={1234567} energy={12345.9} />);
    expect(screen.getByTestId('hud-credits')).toHaveTextContent(`${(1234567).toLocaleString()} CR`);
    expect(screen.getByTestId('hud-energy')).toHaveTextContent(`${(12345).toLocaleString()} EN`);
  });

  it('explains each HUD value in a tooltip on hover', async () => {
    render(<TopHudBar systemName="Hub" credits={5} energy={9} />);
    await userEvent.hover(screen.getByTestId('hud-credits'));
    expect(await screen.findAllByText(/your money/)).not.toHaveLength(0);
    await userEvent.hover(screen.getByTestId('hud-energy'));
    expect(await screen.findAllByText(/fuel for hyperlane jumps/)).not.toHaveLength(0);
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

  it('packs contracts and route leg into the stat row', () => {
    render(
      <TopHudBar
        systemName="Traveling Sol → Kepler"
        credits={5}
        energy={9}
        stats={{
          contractCount: 2,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          routeLeg: { current: 2, total: 4 },
        }}
      />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(within(bar).getByLabelText('2 active contracts')).toHaveTextContent('2 jobs');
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
          maxEnergy: 100,
          timeToFullSeconds: 0,
          routeLeg: { current: 1, total: 3 },
          codex: { discovered: 1, total: 3 },
        }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    const leg = bar.getByLabelText('Route leg 1 of 3');
    const codex = bar.getByLabelText('1 of 3 elements discovered');
    expect(leg.className).toContain('bg-muted');
    expect(leg.className).not.toContain('bg-warning');
    expect(leg.className).toContain('h-6');
    expect(codex.className).toContain('bg-muted');
  });

  it('shows labelled Recon and Survey probe pills (only tiers on board) with tooltips', async () => {
    render(
      <TopHudBar
        systemName="Spaceport"
        credits={1}
        energy={1}
        stats={{
          contractCount: 0,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          probes: { recon: 2, survey: 0 },
        }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    expect(bar.getByTestId('hud-recon-probes')).toHaveTextContent('2 recon');
    expect(bar.queryByTestId('hud-survey-probes')).not.toBeInTheDocument();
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
        stats={{ contractCount: 0, maxEnergy: 100, timeToFullSeconds: 0 }}
      />
    );
    expect(screen.queryByTestId('hud-recon-probes')).not.toBeInTheDocument();
  });

  it('shows the route synopsis "Sol · 3 stops to Kepler" only with a route plotted', () => {
    const stats = { contractCount: 0, maxEnergy: 100, timeToFullSeconds: 0 };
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

  it('shows pending maintenance once a whole credit has accrued', () => {
    const { rerender } = render(
      <TopHudBar
        systemName="Sol"
        credits={100}
        energy={50}
        stats={{
          contractCount: 0,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          maintenance: { pendingCredits: 3.25, secondsUntilBill: 900 },
        }}
      />
    );
    expect(screen.getByTestId('hud-pending-maintenance')).toHaveTextContent('Maint 3 CR');
    rerender(
      <TopHudBar
        systemName="Sol"
        credits={100}
        energy={50}
        stats={{
          contractCount: 0,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          maintenance: { pendingCredits: 0.4, secondsUntilBill: 3500 },
        }}
      />
    );
    expect(screen.queryByTestId('hud-pending-maintenance')).not.toBeInTheDocument();
  });

  it('shows what is being mined with its percent done, and discovered/total elements', () => {
    render(
      <TopHudBar
        systemName="Mining on Kepler b"
        credits={1}
        energy={1}
        stats={{
          contractCount: 0,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          mining: { symbol: 'Fe', name: 'Iron', percent: 42 },
          codex: { discovered: 12, total: 118 },
        }}
      />
    );
    const bar = screen.getByTestId('top-hud-bar');
    expect(within(bar).getByLabelText('Mining Iron, 42% done')).toHaveTextContent('Fe 42%');
    expect(within(bar).getByLabelText('12 of 118 elements discovered')).toHaveTextContent('12/118');
  });

  it('omits the leg chip when no route is underway and hides empty counters', () => {
    render(
      <TopHudBar
        systemName="Sol"
        credits={5}
        energy={9}
        stats={{ contractCount: 0, maxEnergy: 100, timeToFullSeconds: 0 }}
      />
    );
    expect(screen.queryByLabelText(/Route leg/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/active contracts/)).not.toBeInTheDocument();
  });

  it('shows "system › body" as the location when the ship is at a body', () => {
    render(
      <TopHudBar
        systemName="Landed Mining"
        locationName="Kepler"
        credits={0}
        energy={0}
        stats={{ contractCount: 0, maxEnergy: 100, timeToFullSeconds: 0, bodyName: 'Kepler b-1' }}
      />
    );
    expect(screen.getByText('Kepler › Kepler b-1')).toBeInTheDocument();
  });

  it('renders "Origin → Destination" mid-hop', () => {
    render(
      <TopHudBar systemName="Sol" inTransit transitTargetName="Proxima" credits={1} energy={2} />
    );
    expect(screen.getByText('Sol → Proxima')).toBeInTheDocument();
  });

  it('shows energy as amount/max with the time to full, and drops the timer when full', () => {
    const stats = { contractCount: 0, maxEnergy: 100, timeToFullSeconds: 2520 };
    const { rerender } = render(
      <TopHudBar systemName="Hub" credits={1} energy={58} stats={stats} />
    );
    expect(screen.getByTestId('hud-energy')).toHaveTextContent('58/100 · 42m to full');
    expect(screen.getByLabelText('58 energy, full in 42m')).toBeInTheDocument();
    rerender(
      <TopHudBar
        systemName="Hub"
        credits={1}
        energy={100}
        stats={{ ...stats, timeToFullSeconds: 0 }}
      />
    );
    expect(screen.getByTestId('hud-energy')).toHaveTextContent(/^100\/100$/);
  });

  it('rounds the refill time up to whole minutes', () => {
    render(
      <TopHudBar
        systemName="Hub"
        credits={1}
        energy={99}
        stats={{ contractCount: 0, maxEnergy: 100, timeToFullSeconds: 59 }}
      />
    );
    expect(screen.getByTestId('hud-energy')).toHaveTextContent('99/100 · 1m to full');
  });

  it('every pill is tappable and opens a popover explaining the value', async () => {
    render(
      <TopHudBar
        systemName="Hub"
        credits={250}
        energy={58}
        stats={{
          contractCount: 2,
          maxEnergy: 100,
          timeToFullSeconds: 2520,
          routeLeg: { current: 2, total: 4 },
          routeSynopsis: { fromName: 'Sol', stops: 3, destinationName: 'Kepler' },
          mining: { symbol: 'Fe', name: 'Iron', percent: 42 },
          codex: { discovered: 12, total: 118 },
          probes: { recon: 2, survey: 1 },
          maintenance: { pendingCredits: 3.25, secondsUntilBill: 900 },
        }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    const cases: [HTMLElement, string, RegExp][] = [
      [bar.getByTestId('hud-credits'), 'Credits (CR)', /250 CR/],
      [bar.getByTestId('hud-energy'), 'Energy (EN)', /58\/100 EN/],
      [bar.getByLabelText('Route leg 2 of 4'), 'Route leg', /Leg 2\/4/],
      [bar.getByTestId('hud-route-synopsis'), 'Plotted route', /3 stops to Kepler/],
      [bar.getByLabelText('Mining Iron, 42% done'), 'Mining progress', /42% of cycle/],
      [bar.getByLabelText('12 of 118 elements discovered'), 'Codex progress', /106 remaining/],
      [bar.getByLabelText('2 active contracts'), 'Active contracts', /2 active jobs/],
      [bar.getByTestId('hud-recon-probes'), 'Recon Probes', /2 Recon Probes on board/],
      [bar.getByTestId('hud-survey-probes'), 'Survey Probes', /1 Survey Probes on board/],
      [bar.getByTestId('hud-pending-maintenance'), 'Pending maintenance', /Maint 3 CR pending/],
    ];
    for (const [pill, title, value] of cases) {
      await userEvent.click(pill);
      const popover = await screen.findByTestId('hud-info-popover');
      expect(within(popover).getByText(value)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(within(popover).getByText('What this is')).toBeInTheDocument();
      expect(within(popover).getByText('Why it matters')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
      expect(screen.queryByTestId('hud-info-popover')).not.toBeInTheDocument();
    }
  });

  it('keeps every tappable pill at the compact HUD size, not a 44px touch target', () => {
    render(
      <TopHudBar
        systemName="Hub"
        credits={250}
        energy={58}
        stats={{
          contractCount: 2,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          routeLeg: { current: 2, total: 4 },
          routeSynopsis: { fromName: 'Sol', stops: 3, destinationName: 'Kepler' },
          codex: { discovered: 12, total: 118 },
        }}
      />
    );
    const bar = within(screen.getByTestId('top-hud-bar'));
    for (const pill of [
      bar.getByTestId('hud-credits'),
      bar.getByTestId('hud-energy'),
      bar.getByLabelText('Route leg 2 of 4'),
      bar.getByLabelText('12 of 118 elements discovered'),
      bar.getByLabelText('2 active contracts'),
      bar.getByTestId('hud-route-synopsis'),
    ]) {
      expect(pill.className).not.toContain('min-h-[44px]');
      expect(pill.className).not.toContain('min-w-[44px]');
      // Marked exempt from the e2e 44px touch-geometry sweep.
      expect(pill).toHaveAttribute('data-hud-info-pill', 'true');
    }
    for (const pill of [
      bar.getByTestId('hud-credits'),
      bar.getByTestId('hud-energy'),
      bar.getByLabelText('Route leg 2 of 4'),
      bar.getByLabelText('12 of 118 elements discovered'),
      bar.getByLabelText('2 active contracts'),
    ]) {
      expect(pill.className).toContain('h-6');
    }
    expect(bar.getByTestId('hud-route-synopsis').className).not.toContain('min-h-[44px]');
  });

  it('opens a pill popover from the keyboard', async () => {
    render(<TopHudBar systemName="Hub" credits={5} energy={9} />);
    const credits = screen.getByTestId('hud-credits');
    credits.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText('Credits (CR)')).toBeInTheDocument();
  });

  it('labels one contract as a job', () => {
    render(
      <TopHudBar
        systemName="Hub"
        credits={1}
        energy={1}
        stats={{ maxEnergy: 100, timeToFullSeconds: 0, contractCount: 1 }}
      />
    );
    expect(screen.getByLabelText('1 active contracts')).toHaveTextContent('1 job');
  });

  it('puts the next pill beside the help pill in the title row', () => {
    render(
      <TopHudBar
        systemName="Hub"
        credits={1}
        energy={1}
        help={<ActionButton>Help pill</ActionButton>}
        next={<ActionButton>Next pill</ActionButton>}
      />
    );
    const titleRow = screen.getByRole('heading', { level: 1 }).parentElement;
    expect(titleRow).toContainElement(screen.getByRole('button', { name: 'Help pill' }));
    expect(titleRow).toContainElement(screen.getByRole('button', { name: 'Next pill' }));
  });

  it.each([
    ['in transit, where the title fills the first row', { inTransit: true }],
    [
      'while a route leg chip fills the title row',
      {
        stats: {
          contractCount: 0,
          maxEnergy: 100,
          timeToFullSeconds: 0,
          routeLeg: { current: 2, total: 2 },
        },
      },
    ],
  ])('moves the next pill to the wallet row %s', (_label, extra) => {
    render(
      <TopHudBar
        systemName="Traveling"
        credits={1}
        energy={1}
        help={<ActionButton>Help pill</ActionButton>}
        next={<ActionButton>Next pill</ActionButton>}
        {...extra}
      />
    );
    const help = screen.getByRole('button', { name: 'Help pill' });
    const next = screen.getByRole('button', { name: 'Next pill' });
    const titleRow = screen.getByRole('heading', { level: 1 }).parentElement;
    expect(titleRow).toContainElement(help);
    expect(titleRow).not.toContainElement(next);
    expect(next.closest('div.h-7')).toContainElement(screen.getByTestId('hud-credits'));
  });
});
