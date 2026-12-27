import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColonyStatusView } from '@/engine/colony.types';
import { colonyControls, criteriaWith } from '@/test/colonyControls';
import { establishingView } from '@/test/colonyView';
import { OrbitingColony, type OrbitingColonyControls } from './OrbitingColony';

function renderColony(controls: OrbitingColonyControls) {
  return render(<OrbitingColony bodyName="Earth" controls={controls} />);
}

const active: ColonyStatusView = {
  kind: 'active',
  profitSharePct: 7,
  totalProfitCr: 1234,
  hourlyPayoutCr: 56,
  ageSeconds: 7200,
};

describe('the offer', () => {
  it('names the cost and, with every criterion met, Establish Colony begins the build', async () => {
    const controls = colonyControls();
    renderColony(controls);
    expect(screen.getByText(/500 CR upfront/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Establish Colony' }));
    expect(controls.onEstablish).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('with a criterion not met, Establish Colony opens the criteria instead of building', async () => {
    const controls = colonyControls({
      criteria: criteriaWith({ funds: 'Establishing a colony costs 500 CR; you have 120 CR.' }),
    });
    renderColony(controls);
    await userEvent.click(screen.getByRole('button', { name: 'Establish Colony' }));
    expect(controls.onEstablish).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Mining colony' });
    expect(within(dialog).getByText(/profit share of the elements mined/)).toBeInTheDocument();
    expect(
      within(dialog).getByText('Establishing a colony costs 500 CR; you have 120 CR.')
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText('Met')).toHaveLength(2);
    expect(within(dialog).getByText('Not yet')).toBeInTheDocument();
  });
});

describe('the colony guide', () => {
  const guide = () => screen.getByRole('dialog', { name: 'How mining colonies work' });

  it('opens from the offer and from a build, but a running colony needs no guide button', async () => {
    const { unmount } = renderColony(colonyControls());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    expect(guide()).toBeInTheDocument();
    unmount();
    const building = renderColony(colonyControls({ status: establishingView() }));
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    expect(guide()).toBeInTheDocument();
    building.unmount();
    renderColony(colonyControls({ status: active }));
    expect(
      screen.queryByRole('button', { name: 'How mining colonies work' })
    ).not.toBeInTheDocument();
  });

  it('explains the mechanic, the tiers, the victory link and where the proceeds are', async () => {
    renderColony(colonyControls());
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    const dialog = within(guide());
    expect(dialog.getByText(/Pay 500 CR once/)).toBeInTheDocument();
    expect(dialog.getByText(/no upkeep/)).toBeInTheDocument();
    expect(dialog.getByText(/up to 25%/)).toBeInTheDocument();
    expect(dialog.getByText(/2× the time of the one before/)).toBeInTheDocument();
    expect(dialog.getByText(/logging all 118 elements/)).toBeInTheDocument();
    expect(dialog.getByText(/keeps your Credits above the bankruptcy line/)).toBeInTheDocument();
    expect(dialog.getByText(/In Comms, Financials lists each colony/)).toBeInTheDocument();
    expect(dialog.getByText(/filtered to Financial/)).toBeInTheDocument();
  });

  it('lists the tier schedule with what each tier pays an hour', async () => {
    renderColony(colonyControls());
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    const tiers = within(screen.getByLabelText('Tier schedule'));
    expect(tiers.getByText('1% · 10m')).toBeInTheDocument();
    expect(tiers.getByText('15 CR/hr')).toBeInTheDocument();
    expect(tiers.getByText('2% · 20m')).toBeInTheDocument();
    expect(tiers.getByText('3% · 40m')).toBeInTheDocument();
    expect(tiers.getByText('45 CR/hr')).toBeInTheDocument();
  });

  it('has one button to close it, Got it, rather than a Cancel next to it', async () => {
    renderColony(colonyControls());
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    expect(within(guide()).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(within(guide()).getByRole('button', { name: 'Got it' })).toBeInTheDocument();
  });

  it('closes with Got it', async () => {
    renderColony(colonyControls());
    await userEvent.click(screen.getByRole('button', { name: 'How mining colonies work' }));
    await userEvent.click(within(guide()).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the build under way', () => {
  const build = establishingView({ progressPct: 50, secondsToNext: 300.4, nextHourlyPayoutCr: 16 });

  it('shows the tier held, the time to the next tier and its progress as whole numbers', () => {
    renderColony(colonyControls({ status: build }));
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('Next tier: 1%')).toBeInTheDocument();
    expect(screen.getByText('5m 1s')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Progress to the 1% tier: 50 percent' })
    ).toBeInTheDocument();
  });

  it('shows what the colony pays an hour now and at the next tier, side by side', () => {
    renderColony(colonyControls({ status: build }));
    const payout = screen.getByLabelText('Colony payout per hour');
    expect(within(payout).getByText('Pays now at 0%')).toBeInTheDocument();
    expect(within(payout).getByText('0 CR/hr')).toBeInTheDocument();
    expect(within(payout).getByText('Pays at 1%')).toBeInTheDocument();
    expect(within(payout).getByText('16 CR/hr')).toBeInTheDocument();
  });

  it('shows only the current payout once the top tier is reached', () => {
    const top = establishingView({
      tier: 25,
      progressPct: 100,
      secondsToNext: 0,
      finishable: true,
      hourlyPayoutCr: 400,
      nextTier: null,
      nextHourlyPayoutCr: null,
    });
    renderColony(colonyControls({ status: top }));
    const payout = screen.getByLabelText('Colony payout per hour');
    expect(within(payout).getByText('400 CR/hr')).toBeInTheDocument();
    expect(within(payout).queryByText(/Pays at/)).not.toBeInTheDocument();
    expect(screen.getByText('Top tier reached')).toBeInTheDocument();
  });

  it('has no accelerate or finish button of its own: only the guide and Colony Status', () => {
    renderColony(colonyControls({ status: establishingView({ tier: 1, finishable: true }) }));
    expect(screen.queryByRole('button', { name: /Tap to accelerate/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish Colony' })).not.toBeInTheDocument();
    expect(screen.getByText(/Finish it from Colony Status/)).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'How mining colonies work',
      'Colony Status',
    ]);
  });

  it('says how to unlock finishing until the first tier is earned', () => {
    renderColony(colonyControls({ status: build }));
    expect(screen.getByText(/Earn 1% to finish from Colony Status/)).toBeInTheDocument();
  });
});

describe('Colony Status', () => {
  it('a running colony is one row that opens its profit', async () => {
    renderColony(colonyControls({ status: active }));
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
    expect(screen.getByText('7% share · 56 CR/hr · 1,234 CR earned')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByText('1,234 CR')).toBeInTheDocument();
    expect(within(dialog).getByText('7%')).toBeInTheDocument();
    expect(within(dialog).getByText('56 CR/hr')).toBeInTheDocument();
    expect(within(dialog).getByText(/under Comms, Financials/)).toBeInTheDocument();
  });

  it('floats mid-screen instead of docking to the bottom edge', async () => {
    renderColony(colonyControls({ status: establishingView() }));
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(dialog.className).toContain('top-1/2');
    expect(dialog.className).not.toContain('bottom-0');
  });

  it('a build lists the hourly pay now and at the next tier', async () => {
    const status = establishingView({
      tier: 3,
      hourlyPayoutCr: 48,
      nextTier: 4,
      nextHourlyPayoutCr: 64,
    });
    renderColony(colonyControls({ status }));
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByText('Pays now at 3%')).toBeInTheDocument();
    expect(within(dialog).getByText('48 CR/hr')).toBeInTheDocument();
    expect(within(dialog).getByText('Pays at 4%')).toBeInTheDocument();
    expect(within(dialog).getByText('64 CR/hr')).toBeInTheDocument();
  });

  it('an active colony can be removed, after a confirmation', async () => {
    const controls = colonyControls({ status: active });
    renderColony(controls);
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove colony' }));
    expect(controls.onRemove).not.toHaveBeenCalled();
    const confirm = screen.getByRole('dialog', { name: 'Remove the colony on Earth?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove colony' }));
    expect(controls.onRemove).toHaveBeenCalledTimes(1);
  });

  it('a build under way has no Cancel or Remove button, only Finish and Close', async () => {
    const controls = colonyControls({
      status: establishingView({ tier: 2, progressPct: 10, secondsToNext: 900, finishable: true }),
    });
    renderColony(controls);
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByRole('button', { name: 'Finish Colony' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Remove colony' })).not.toBeInTheDocument();
    expect(controls.onRemove).not.toHaveBeenCalled();
  });

  it('a build that is not finishable: Finish Colony is disabled', async () => {
    renderColony(colonyControls({ status: establishingView({ progressPct: 40 }) }));
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    expect(screen.getByRole('button', { name: 'Finish Colony' })).toBeDisabled();
  });

  it('a finishable build: Finish Colony locks it in', async () => {
    const onFinish = vi.fn();
    const status = establishingView({
      tier: 3,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
    });
    renderColony(colonyControls({ status, onFinish }));
    await userEvent.click(screen.getByRole('button', { name: /Colony Status/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish Colony' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
