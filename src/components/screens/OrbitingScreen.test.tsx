import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import type { ColonyCriterion, ColonyCriterionId, ColonyStatusView } from '@/engine/colony.types';
import { OrbitingActionDock, OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';
import type { OrbitingColonyControls } from './OrbitingColonyButton';

const minable = ELEMENTS.filter((e) => ['H', 'Fe'].includes(e.symbol));

const preScan: OrbitingScreenProps = deepFreeze({
  bodyName: 'Mercury',
  moonCount: 0,
  isScanned: false,
  minableElements: [],
  establishing: false,
  establishmentTier: 0,
  establishmentProgressPct: 0,
  establishmentSecondsToNext: 0,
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
    establishing: true,
    establishmentTier: 0,
    establishmentProgressPct: 50,
    establishmentSecondsToNext: 300,
    colony: null,
  });

  it('shows the current tier, progress and time to the next tier', () => {
    const onAccelerate = vi.fn();
    const onFinish = vi.fn();
    render(
      <OrbitingScreen
        {...establishing}
        onAccelerateColonyBuild={onAccelerate}
        onFinishColony={onFinish}
      />
    );
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText(/5m to the next tier/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tap to accelerate/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finish Colony' })).toBeDisabled();
  });

  it('enables Finish Colony once the first tier is earned', () => {
    render(<OrbitingScreen {...establishing} establishmentTier={1} onFinishColony={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Finish Colony' })).not.toBeDisabled();
  });

  it('taps accelerate the establishment', async () => {
    const onAccelerate = vi.fn();
    render(
      <OrbitingScreen
        {...establishing}
        onAccelerateColonyBuild={onAccelerate}
        onFinishColony={vi.fn()}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Tap to accelerate/ }));
    expect(onAccelerate).toHaveBeenCalledTimes(1);
  });

  it('finishing locks in the colony', async () => {
    const onFinish = vi.fn();
    render(<OrbitingScreen {...establishing} establishmentTier={1} onFinishColony={onFinish} />);
    await userEvent.click(screen.getByRole('button', { name: 'Finish Colony' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

const CRITERION_LABELS: Record<ColonyCriterionId, string> = {
  orbiting: 'Orbiting this body',
  'no-colony': 'No colony on it yet',
  'no-other-build': 'No other colony being built',
  funds: '500 CR upfront',
};

/** The four colony rules, each met unless it has a reason in `unmet`. */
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
        'no-other-build': 'An establishment is already in progress on Drake e.',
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
      within(dialog).getByText('An establishment is already in progress on Drake e.')
    ).toBeInTheDocument();
    expect(within(dialog).getAllByText('Met')).toHaveLength(3);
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
    expect(within(dialog).getByText('56 CR an hour')).toBeInTheDocument();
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

  it('a build can be cancelled, and Keep it returns to the status without removing', async () => {
    const status: ColonyStatusView = {
      kind: 'establishing',
      tier: 2,
      progressPct: 10,
      secondsToNext: 900,
      finishable: true,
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
    await userEvent.click(screen.getByRole('button', { name: 'Cancel build' }));
    const confirm = screen.getByRole('dialog', { name: 'Cancel the colony on Earth?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Keep it' }));
    expect(colony.onRemove).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Colony status: Earth' })).toBeInTheDocument();
  });

  it('a build that is not finishable: Finish Colony in the status is disabled', async () => {
    const status: ColonyStatusView = {
      kind: 'establishing',
      tier: 0,
      progressPct: 40,
      secondsToNext: 600,
      finishable: false,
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
    await userEvent.click(screen.getByRole('button', { name: 'Colony Status' }));
    expect(screen.getByRole('button', { name: 'Finish Colony' })).toBeDisabled();
  });

  it('a finishable build: Finish Colony in the status locks it in', async () => {
    const onFinish = vi.fn();
    const status: ColonyStatusView = {
      kind: 'establishing',
      tier: 3,
      progressPct: 60,
      secondsToNext: 1680,
      finishable: true,
    };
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
