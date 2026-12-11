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
  scanProgress: 40,
  scanComplete: false,
  scanRemainingSeconds: 18,
});

describe('OrbitingScreen', () => {
  it('pre-scan: shows scan progress without hints or a Safe/Unsafe badge', () => {
    render(<OrbitingScreen {...preScan} />);
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Scan' })).toHaveAttribute(
      'aria-valuetext',
      '0:18 left to scan'
    );
    expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    expect(screen.queryByText('Minable Elements')).not.toBeInTheDocument();
  });

  it('pre-scan complete: announces resources identified', () => {
    render(<OrbitingScreen {...preScan} scanComplete scanProgress={100} />);
    expect(screen.getByText('Scan Complete — Resources Identified')).toBeInTheDocument();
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
  it('unscanned: Accelerate Scan + Back to System, no Approach', async () => {
    const onTimeSkip = vi.fn();
    const onBackToSystem = vi.fn();
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned={false}
        scanRemainingSeconds={10}
        scanComplete={false}
        onTimeSkip={onTimeSkip}
        onApproachLanding={onApproachLanding}
        onBackToSystem={onBackToSystem}
      />
    );
    expect(screen.queryByRole('button', { name: /Approach/ })).not.toBeInTheDocument();
    // Rapid taps climb the combo tier; the dock must report the TIER (not the skip).
    const accelerate = screen.getByRole('button', { name: /Accelerate Scan/ });
    for (let i = 0; i < 4; i++) await userEvent.click(accelerate);
    await userEvent.click(screen.getByRole('button', { name: /Back to System/ }));
    expect(onTimeSkip.mock.calls).toEqual([[0], [1], [2], [3]]);
    expect(onBackToSystem).toHaveBeenCalledTimes(1);
    expect(onApproachLanding).not.toHaveBeenCalled();
  });

  it('scan finished: Accelerate Scan disappears, Land appears', async () => {
    const onApproachLanding = vi.fn();
    render(
      <OrbitingActionDock
        isScanned
        scanRemainingSeconds={0}
        scanComplete
        onTimeSkip={vi.fn()}
        onApproachLanding={onApproachLanding}
        onBackToSystem={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Accelerate Scan/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });
});
