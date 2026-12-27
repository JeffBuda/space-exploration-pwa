import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrbitingActionDock, type OrbitingActionDockProps } from './OrbitingActionDock';

function renderDock(props: Partial<OrbitingActionDockProps> = {}) {
  const handlers = {
    onScanBody: vi.fn(),
    onApproachLanding: vi.fn(),
    onBackToSystem: vi.fn(),
  };
  render(<OrbitingActionDock isScanned={false} bodyName="Mercury" {...handlers} {...props} />);
  return handlers;
}

const isPrimary = (name: string | RegExp) =>
  screen.getByRole('button', { name }).className.includes('bg-primary');

describe('OrbitingActionDock', () => {
  it('unscanned: Scan <body> is the one primary, with Back to System and no Land', async () => {
    const { onScanBody } = renderDock();
    expect(screen.queryByRole('button', { name: 'Land' })).not.toBeInTheDocument();
    expect(isPrimary('Scan Mercury')).toBe(true);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Scan Mercury' }));
    expect(onScanBody).toHaveBeenCalledTimes(1);
  });

  it('scanned: Scan disappears and Land is the one primary', async () => {
    const { onApproachLanding } = renderDock({ isScanned: true });
    expect(screen.queryByRole('button', { name: 'Scan Mercury' })).not.toBeInTheDocument();
    expect(isPrimary('Land')).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });

  it('Back to System is never primary and dispatches', async () => {
    const { onBackToSystem } = renderDock({ isScanned: true });
    expect(isPrimary(/Back to System/)).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: /Back to System/ }));
    expect(onBackToSystem).toHaveBeenCalledTimes(1);
  });

  it('carries no colony button: the colony card owns Establish and Colony Status', () => {
    renderDock({ isScanned: true });
    expect(screen.queryByRole('button', { name: 'Establish Colony' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Colony Status' })).not.toBeInTheDocument();
  });
});

describe('OrbitingActionDock during a colony build', () => {
  it('Tap to accelerate becomes the one primary and Land steps down to secondary', async () => {
    const onAccelerate = vi.fn();
    const { onApproachLanding } = renderDock({
      isScanned: true,
      onAccelerateColonyBuild: onAccelerate,
    });
    expect(isPrimary(/Tap to accelerate/)).toBe(true);
    expect(isPrimary('Land')).toBe(false);
    expect(screen.getByRole('button', { name: 'Land' }).className).toContain('bg-secondary');
    await userEvent.click(screen.getByRole('button', { name: /Tap to accelerate/ }));
    expect(onAccelerate).toHaveBeenCalledWith(expect.any(Number));
    await userEvent.click(screen.getByRole('button', { name: 'Land' }));
    expect(onApproachLanding).toHaveBeenCalledTimes(1);
  });

  it('Scan steps down too while the body is unscanned', () => {
    renderDock({ onAccelerateColonyBuild: vi.fn() });
    expect(isPrimary('Scan Mercury')).toBe(false);
    expect(isPrimary(/Tap to accelerate/)).toBe(true);
  });

  it('puts the primary last, below Back to System and Land', () => {
    renderDock({ isScanned: true, onAccelerateColonyBuild: vi.fn() });
    const names = screen.getAllByRole('button').map((button) => button.textContent.trim());
    expect(names).toEqual(['Back to System', 'Land', expect.stringContaining('Tap to accelerate')]);
  });

  it('disables Tap to accelerate once the build is at its top tier', () => {
    renderDock({
      isScanned: true,
      onAccelerateColonyBuild: vi.fn(),
      colonyBuildComplete: true,
    });
    expect(screen.getByRole('button', { name: /Tap to accelerate/ })).toBeDisabled();
  });
});
