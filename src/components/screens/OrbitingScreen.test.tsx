import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { OrbitingActionDock, OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';

const minable = ELEMENTS.filter((e) => ['H', 'Fe'].includes(e.symbol));

const preScan: OrbitingScreenProps = deepFreeze({
  bodyName: 'Mercury',
  moonCount: 0,
  isScanned: false,
  minableElements: [],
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

  it('uses the singular for a single moon and hides the count when there are none', () => {
    const { unmount } = render(<OrbitingScreen {...preScan} moonCount={1} />);
    expect(screen.getByText('1 moon')).toBeInTheDocument();
    unmount();
    render(<OrbitingScreen {...preScan} moonCount={0} />);
    expect(screen.queryByText(/moons?$/)).not.toBeInTheDocument();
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
        onScanBody={vi.fn()}
        onApproachLanding={onApproachLanding}
        onBackToSystem={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Scan Mercury' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });
});
