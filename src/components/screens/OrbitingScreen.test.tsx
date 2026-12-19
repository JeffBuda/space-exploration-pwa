import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { OrbitingActionDock, OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';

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

describe('OrbitingActionDock', () => {
  it('unscanned: Scan <body> + Back to System, no Land', async () => {
    const onScanBody = vi.fn();
    const onBackToSystem = vi.fn();
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned={false}
        bodyName="Mercury"
        establishing={false}
        onScanBody={onScanBody}
        onApproachLanding={onApproachLanding}
        onBackToSystem={onBackToSystem}
      />
    );
    expect(screen.queryByRole('button', { name: 'Land' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Scan Mercury' }));
    await userEvent.click(screen.getByRole('button', { name: /Back to System/ }));
    expect(onScanBody).toHaveBeenCalledTimes(1);
    expect(onBackToSystem).toHaveBeenCalledTimes(1);
    expect(onApproachLanding).not.toHaveBeenCalled();
  });

  it('scanned: Scan disappears, Land appears', async () => {
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Mercury"
        establishing={false}
        onScanBody={vi.fn()}
        onApproachLanding={onApproachLanding}
        onBackToSystem={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Scan Mercury' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });

  it('scanned and eligible: Establish Colony beside Land', async () => {
    const onEstablishColony = vi.fn();
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        establishing={false}
        canEstablishColony
        onEstablishColony={onEstablishColony}
        onApproachLanding={onApproachLanding}
        onBackToSystem={vi.fn()}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Establish Colony' }));
    expect(onEstablishColony).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });

  it('hides Establish Colony when the body is not eligible', () => {
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        establishing={false}
        canEstablishColony={false}
        onEstablishColony={vi.fn()}
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
  });

  it('while establishing: Land remains, Establish Colony does not', () => {
    render(
      <OrbitingActionDock
        isScanned
        bodyName="Earth"
        establishing
        onApproachLanding={vi.fn()}
        onBackToSystem={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Land' })).toBeInTheDocument();
  });
});
