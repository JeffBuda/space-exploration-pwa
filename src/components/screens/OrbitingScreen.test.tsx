import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { OrbitingActionDock, OrbitingScreen, type OrbitingScreenProps } from './OrbitingScreen';

const minable = ELEMENTS.filter((e) => ['H', 'Fe'].includes(e.symbol));

const preScan: OrbitingScreenProps = deepFreeze({
  bodyName: 'Mercury',
  isScanned: false,
  spectralHints: ['Fe', 'Si'],
  minableElements: [],
  scanProgress: 40,
  scanComplete: false,
  scanRemainingSeconds: 18,
});

describe('OrbitingScreen', () => {
  it('pre-scan: shows spectral hints and scan progress but hides Safe/Unsafe', () => {
    render(<OrbitingScreen {...preScan} safety="unsafe" />);
    expect(screen.getByRole('heading', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('Spectral Hints')).toBeInTheDocument();
    const ring = screen.getByRole('progressbar', { name: 'Scan' });
    expect(ring).toHaveAttribute('aria-valuenow', '40');
    expect(ring).toHaveAttribute('aria-valuetext', '0:18 left to scan');
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    expect(screen.queryByText('Minable Elements')).not.toBeInTheDocument();
  });

  it('pre-scan complete: announces resources identified', () => {
    render(<OrbitingScreen {...preScan} scanComplete scanProgress={100} />);
    expect(screen.getByText('Scan Complete — Resources Identified')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Scan' })).toHaveAttribute(
      'aria-valuetext',
      '0:00 scan complete'
    );
  });

  it.each([
    ['safe', 'Safe'],
    ['unsafe', 'Unsafe'],
  ] as const)(
    'scanned %s body reveals its classification and minable elements',
    (safety, label) => {
      render(
        <OrbitingScreen
          {...preScan}
          isScanned
          safety={safety}
          minableElements={deepFreeze([...minable])}
        />
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText('Minable Elements')).toBeInTheDocument();
      expect(screen.getByText('Hydrogen')).toBeInTheDocument();
      expect(screen.queryByText('Spectral Hints')).not.toBeInTheDocument();
    }
  );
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
