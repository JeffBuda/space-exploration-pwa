import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import type { ColonyCriterion, ColonyCriterionId, ColonyStatusView } from '@/engine/colony.types';
import { establishingView } from '@/test/colonyView';
import { OrbitingActionDock, OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';
import type { OrbitingColonyControls } from './OrbitingColonyButton';

const minable = ELEMENTS.filter((e) => ['H', 'Fe'].includes(e.symbol));

const preScan: OrbitingScreenProps = deepFreeze({
  bodyName: 'Mercury',
  moonCount: 0,
  isScanned: false,
  minableElements: [],
  establishment: null,
  colony: null,
});

describe('OrbitingScreen', () => {
  it('pre-scan: offers the scan without hints or a Safe/Unsafe badge', () => {
    render(<OrbitingScreen {...preScan} />);
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('Unscanned')).toBeInTheDocument();
    expect(screen.getByText(/Run the orbital scan of Mercury/)).toBeInTheDocument();
    expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    expect(screen.queryByText('Minable Elements')).not.toBeInTheDocument();
  });

  it('pre-scan after a lost scan: shows why the body is still unscanned', () => {
    render(
      <OrbitingScreen
        {...preScan}
        scanNotice="The last scan did not come into focus, so this body is still unscanned."
      />
    );
    expect(screen.getByText(/last scan did not come into focus/)).toBeInTheDocument();
    expect(screen.getByText('Unscanned')).toBeInTheDocument();
  });

  it('scanned body reveals its minable elements without a Safe/Unsafe badge', () => {
    render(<OrbitingScreen {...preScan} isScanned minableElements={deepFreeze([...minable])} />);
    expect(screen.getByText('Minable Elements')).toBeInTheDocument();
    expect(screen.getByText('Hydrogen')).toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
  });

  it('shows the moon count beside the body name when it has moons', () => {
    render(<OrbitingScreen {...preScan} moonCount={2} />);
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('2 moons')).toBeInTheDocument();
  });

  it('shows the body full-width above the elements, muted until scanned', async () => {
    const visualSpec = getBodyVisualSpec('seed-a', { id: 'mercury', kind: 'planet' });
    const { unmount } = render(
      <OrbitingScreen
        {...preScan}
        visualSpec={visualSpec}
        minableElements={deepFreeze([...minable])}
      />
    );
    const wrap = screen.getByTestId('orbiting-body-art');
    const art = await screen.findByTestId('celestial-body-art');
    expect(wrap.className).toContain('w-full');
    expect(art.getAttribute('data-ring-count')).toBe(String(visualSpec.ringCount));
    expect(art.className).toContain('saturate-[0.15]');
    // The picture sits above the unscanned panel in reading order.
    expect(wrap.compareDocumentPosition(screen.getByText('Unscanned'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    unmount();
    render(
      <OrbitingScreen
        {...preScan}
        isScanned
        visualSpec={visualSpec}
        minableElements={deepFreeze([...minable])}
      />
    );
    const scannedArt = await screen.findByTestId('celestial-body-art');
    expect(scannedArt.className).not.toContain('saturate-[0.15]');
    expect(
      screen
        .getByTestId('orbiting-body-art')
        .compareDocumentPosition(screen.getByText('Minable Elements'))
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('renders no picture at all without a visual spec', () => {
    render(<OrbitingScreen {...preScan} />);
    expect(screen.queryByTestId('orbiting-body-art')).not.toBeInTheDocument();
  });

  it('uses the singular for a single moon and hides the count when there are none', () => {
    const { unmount } = render(<OrbitingScreen {...preScan} moonCount={1} />);
    expect(screen.getByText('1 moon')).toBeInTheDocument();
    unmount();
    render(<OrbitingScreen {...preScan} moonCount={0} />);
    expect(screen.queryByText(/moons?$/)).not.toBeInTheDocument();
  });
});

describe('colony establishment', () => {
  const establishing: OrbitingScreenProps = deepFreeze({
    ...preScan,
    isScanned: true,
    minableElements: deepFreeze([...minable]),
    establishment: establishingView({
      progressPct: 50,
      secondsToNext: 300.4,
      hourlyPayoutCr: 0,
      nextTier: 1,
      nextHourlyPayoutCr: 16,
    }),
    colony: null,
  });

  it('shows the current tier, progress and time to the next tier as whole numbers', () => {
    render(<OrbitingScreen {...establishing} onAccelerateColonyBuild={vi.fn()} />);
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('5m 1s to the next tier')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tap to accelerate/ })).toBeInTheDocument();
  });

  it('shows what the colony pays an hour now and at the next tier', () => {
    render(<OrbitingScreen {...establishing} />);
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
    render(<OrbitingScreen {...establishing} establishment={top} />);
    const payout = screen.getByLabelText('Colony payout per hour');
    expect(within(payout).getByText('400 CR/hr')).toBeInTheDocument();
    expect(within(payout).queryByText(/Pays at/)).not.toBeInTheDocument();
    expect(screen.getByText('Top tier reached')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tap to accelerate/ })).toBeDisabled();
  });

  it('taps accelerate the establishment', async () => {
    const onAccelerate = vi.fn();
    render(<OrbitingScreen {...establishing} onAccelerateColonyBuild={onAccelerate} />);
    await userEvent.click(screen.getByRole('button', { name: /Tap to accelerate/ }));
    expect(onAccelerate).toHaveBeenCalledTimes(1);
  });

  it('leaves Finish Colony to Colony Status so the orbit screen has one call to action', () => {
    render(
      <OrbitingScreen
        {...establishing}
        establishment={establishingView({ tier: 1, finishable: true })}
      />
    );
    expect(screen.queryByRole('button', { name: 'Finish Colony' })).not.toBeInTheDocument();
    expect(screen.getByText(/Finish it from Colony Status/)).toBeInTheDocument();
  });

  it('says how to unlock finishing until the first tier is earned', () => {
    render(<OrbitingScreen {...establishing} />);
    expect(screen.getByText(/Earn 1% to finish from Colony Status/)).toBeInTheDocument();
  });
});

const CRITERION_LABELS: Record<ColonyCriterionId, string> = {
  orbiting: 'Orbiting this body',
  'no-colony': 'No colony on it yet',
  funds: '500 CR upfront',
};

/** The three colony rules, each met unless it has a reason in `unmet`. */
function criteriaWith(unmet: Partial<Record<ColonyCriterionId, string>> = {}): ColonyCriterion[] {
  return (Object.keys(CRITERION_LABELS) as ColonyCriterionId[]).map((id) => {
    const reason = unmet[id] ?? null;
    return { id, label: CRITERION_LABELS[id], met: reason === null, reason };
  });
}

const notBuilt: ColonyStatusView = { kind: 'none' };

function colonyControls(overrides: Partial<OrbitingColonyControls> = {}): OrbitingColonyControls {
  return {
    action: 'establish',
    criteria: criteriaWith(),
    status: notBuilt,
    onEstablish: vi.fn(),
    onFinish: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };
}

describe('OrbitingActionDock', () => {
  it('unscanned: Scan <body>, Establish Colony and Back to System, no Land', () => {
    render(
      <OrbitingActionDock
        isScanned={false}
        bodyName="Mercury"
        onScanBody={vi.fn()}
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls()}
      />
    );
    expect(screen.getByRole('button', { name: 'Scan Mercury' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Establish Colony' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Land' })).not.toBeInTheDocument();
  });

  it('scanned: Scan disappears, Land appears', async () => {
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Mercury"
        onScanBody={vi.fn()}
        onApproachLanding={onApproachLanding}
        onBackToSystem={vi.fn()}
        colony={colonyControls()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Scan Mercury' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });

  it('every criterion met: Establish Colony begins the build', async () => {
    const colony = colonyControls();
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colony}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Establish Colony' }));
    expect(colony.onEstablish).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a criterion not met: Establish Colony opens the criteria instead of building', async () => {
    const colony = colonyControls({
      criteria: criteriaWith({
        funds: 'Establishing a colony costs 500 CR; you have 120 CR.',
      }),
    });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colony}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Establish Colony' }));
    expect(colony.onEstablish).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Mining colony' });
    expect(within(dialog).getByText(/profit share of the elements mined/)).toBeInTheDocument();
    expect(
      within(dialog).getByText('Establishing a colony costs 500 CR; you have 120 CR.')
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText('Met')).toHaveLength(2);
    expect(within(dialog).getByText('Not yet')).toBeInTheDocument();
  });

  it('a colony or build exists: Colony Status opens the status, not Establish', async () => {
    const status: ColonyStatusView = {
      kind: 'active',
      profitSharePct: 7,
      totalProfitCr: 1234,
      hourlyPayoutCr: 56,
      ageSeconds: 7200,
    };
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls({ action: 'status', status })}
      />
    );
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByText('1,234 CR')).toBeInTheDocument();
    expect(within(dialog).getByText('7%')).toBeInTheDocument();
    expect(within(dialog).getByText('56 CR/hr')).toBeInTheDocument();
  });

  it('the status sheet floats mid-screen instead of docking to the bottom edge', async () => {
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls({ action: 'status', status: establishingView() })}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(dialog.className).toContain('top-1/2');
    expect(dialog.className).not.toContain('bottom-0');
  });

  it('a build in the status sheet lists the hourly pay now and at the next tier', async () => {
    const status = establishingView({
      tier: 3,
      hourlyPayoutCr: 48,
      nextTier: 4,
      nextHourlyPayoutCr: 64,
    });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls({ action: 'status', status })}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByText('Pays now at 3%')).toBeInTheDocument();
    expect(within(dialog).getByText('48 CR/hr')).toBeInTheDocument();
    expect(within(dialog).getByText('Pays at 4%')).toBeInTheDocument();
    expect(within(dialog).getByText('64 CR/hr')).toBeInTheDocument();
  });

  it('an active colony can be removed, after a confirmation', async () => {
    const status: ColonyStatusView = {
      kind: 'active',
      profitSharePct: 7,
      totalProfitCr: 10,
      hourlyPayoutCr: 5,
      ageSeconds: 60,
    };
    const colony = colonyControls({ action: 'status', status });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colony}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove colony' }));
    expect(colony.onRemove).not.toHaveBeenCalled();
    const confirm = screen.getByRole('dialog', { name: 'Remove the colony on Earth?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove colony' }));
    expect(colony.onRemove).toHaveBeenCalledTimes(1);
  });

  it('a build under way has no Cancel or Remove button, only Finish and Close', async () => {
    const status = establishingView({
      tier: 2,
      progressPct: 10,
      secondsToNext: 900,
      finishable: true,
    });
    const colony = colonyControls({ action: 'status', status });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colony}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    const dialog = screen.getByRole('dialog', { name: 'Colony status: Earth' });
    expect(within(dialog).getByRole('button', { name: 'Finish Colony' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Remove colony' })).not.toBeInTheDocument();
    expect(colony.onRemove).not.toHaveBeenCalled();
  });

  it('a build that is not finishable: Finish Colony in the status is disabled', async () => {
    const status = establishingView({ progressPct: 40 });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls({ action: 'status', status })}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    expect(screen.getByRole('button', { name: 'Finish Colony' })).toBeDisabled();
  });

  it('a finishable build: Finish Colony in the status locks it in', async () => {
    const onFinish = vi.fn();
    const status = establishingView({
      tier: 3,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
    });
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
        colony={colonyControls({ action: 'status', status, onFinish })}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish Colony' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
