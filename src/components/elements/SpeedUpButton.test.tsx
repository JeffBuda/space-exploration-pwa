import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TIME_SKIP_CONFIG } from '@/engine/constants';
import { skipSecondsForTier } from '@/engine/tapCombo';
import { DockSettleScope } from '@/components/layout/DockSettleScope';
import { TapRhythmContext } from '@/hooks/TapRhythmContext';
import { createAppTapRhythm } from '@/hooks/rhythmTimers';
import { SpeedUpButton } from './SpeedUpButton';

describe('SpeedUpButton inside an action dock', () => {
  it('keeps every tap of a rapid streak live, and feeds the shared rhythm', async () => {
    const rhythm = createAppTapRhythm(TIME_SKIP_CONFIG.decayMs);
    const onTap = vi.fn();
    render(
      <TapRhythmContext.Provider value={rhythm}>
        <DockSettleScope>
          <SpeedUpButton onTap={onTap} />
        </DockSettleScope>
      </TapRhythmContext.Provider>
    );
    const button = screen.getByRole('button', { name: /Tap to go faster/ });
    await userEvent.click(button);
    await userEvent.click(button);
    await userEvent.click(button);
    expect(onTap).toHaveBeenCalledTimes(3);
    expect(rhythm.lastClickerTapMs()).not.toBeNull();
  });
});

describe('SpeedUpButton', () => {
  it('renders the default warp label at the base multiplier', () => {
    render(<SpeedUpButton />);
    expect(screen.getByRole('button', { name: /Tap to go faster ×1/ })).toBeInTheDocument();
  });

  it('forwards each tap with the engine skip seconds for its tier', async () => {
    const onTap = vi.fn();
    render(<SpeedUpButton onTap={onTap} />);
    const button = screen.getByRole('button', { name: /Tap to go faster/ });
    await userEvent.click(button);
    await userEvent.click(button);
    await userEvent.click(button);
    await userEvent.click(button);
    expect(onTap.mock.calls).toEqual([
      [skipSecondsForTier(0), 0],
      [skipSecondsForTier(1), 1],
      [skipSecondsForTier(2), 2],
      [skipSecondsForTier(3), 3],
    ]);
  });

  it('shows the multiplier the centralized config gives the current tier', async () => {
    render(<SpeedUpButton />);
    const button = screen.getByRole('button', { name: /Tap to go faster/ });
    // Four rapid taps reach tier 3, the first tier whose skip exceeds 1s.
    for (let i = 0; i < 4; i += 1) {
      await userEvent.click(button);
    }
    expect(button).toHaveTextContent(`×${skipSecondsForTier(3)}`);
    expect(skipSecondsForTier(3)).toBe(Math.floor(TIME_SKIP_CONFIG.comboBase ** 3));
  });

  it('is a tall full-width thumb-zone target by default', () => {
    render(<SpeedUpButton />);
    const button = screen.getByRole('button', { name: /Tap to go faster/ });
    expect(button.className).toContain('min-h-[72px]');
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('bg-primary');
  });

  it('supports a custom label and hiding the multiplier', () => {
    render(<SpeedUpButton label="Tap to accelerate" tall={false} showMultiplier={false} />);
    const button = screen.getByRole('button', { name: 'Tap to accelerate' });
    expect(button.className).toContain('min-w-[140px]');
    expect(button.className).not.toContain('min-h-[72px]');
  });

  it('ignores taps while disabled', async () => {
    const onTap = vi.fn();
    render(<SpeedUpButton onTap={onTap} disabled />);
    await userEvent.click(screen.getByRole('button', { name: /Tap to go faster/ }));
    expect(onTap).not.toHaveBeenCalled();
  });
});
