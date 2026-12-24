import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TIME_SKIP_CONFIG } from '@/engine/constants';
import { TapRhythmContext } from '@/hooks/TapRhythmContext';
import type { TapRhythm } from '@/lib/tapRhythm';
import { createAppTapRhythm } from '@/hooks/rhythmTimers';
import { DockSettleScope } from '@/components/layout/DockSettleScope';
import { ActionButton } from './ActionButton';

function renderInDock(rhythm: TapRhythm, ui: ReactNode) {
  return render(
    <TapRhythmContext.Provider value={rhythm}>
      <DockSettleScope>{ui}</DockSettleScope>
    </TapRhythmContext.Provider>
  );
}

describe('ActionButton in an action dock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls onClick normally outside a dock', () => {
    const onClick = vi.fn();
    render(<ActionButton onClick={onClick}>Launch</ActionButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Launch' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('swallows a CTA tap and shows it settling right after a clicker tap', () => {
    const rhythm = createAppTapRhythm(TIME_SKIP_CONFIG.decayMs);
    const onClick = vi.fn();
    renderInDock(rhythm, <ActionButton onClick={onClick}>Take Off</ActionButton>);
    act(() => {
      rhythm.recordClickerTap(Date.now());
    });
    const button = screen.getByRole('button', { name: 'Take Off' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveClass('opacity-60');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('admits the CTA tap once the window has passed', () => {
    const rhythm = createAppTapRhythm(TIME_SKIP_CONFIG.decayMs);
    const onClick = vi.fn();
    renderInDock(rhythm, <ActionButton onClick={onClick}>Take Off</ActionButton>);
    act(() => {
      rhythm.recordClickerTap(Date.now());
    });
    act(() => {
      vi.advanceTimersByTime(TIME_SKIP_CONFIG.decayMs);
    });
    const button = screen.getByRole('button', { name: 'Take Off' });
    expect(button).not.toHaveAttribute('aria-disabled');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keeps an exempt button live during the window', () => {
    const rhythm = createAppTapRhythm(TIME_SKIP_CONFIG.decayMs);
    const onClick = vi.fn();
    renderInDock(
      rhythm,
      <ActionButton exemptFromDockSettle onClick={onClick}>
        Tap
      </ActionButton>
    );
    act(() => {
      rhythm.recordClickerTap(Date.now());
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tap' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('ActionButton', () => {
  it('caps its width on desktop even when a caller asks for full width', () => {
    render(<ActionButton className="w-full">Launch</ActionButton>);
    const button = screen.getByRole('button', { name: 'Launch' });
    expect(button).toHaveClass('w-full', 'lg:max-w-72');
  });

  it('lets list-card rows opt out of the desktop cap', () => {
    render(<ActionButton className="w-full lg:max-w-none">Row</ActionButton>);
    const button = screen.getByRole('button', { name: 'Row' });
    expect(button).toHaveClass('lg:max-w-none');
    expect(button).not.toHaveClass('lg:max-w-72');
  });

  it('marks icon-only buttons so desktop density keeps them square', () => {
    render(<ActionButton iconOnly aria-label="Close" />);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('data-icon', 'true');
  });

  it('draws a disabled label in muted-foreground on muted instead of fading the whole button', () => {
    render(<ActionButton disabled>Wait</ActionButton>);
    const button = screen.getByRole('button', { name: 'Wait' });
    expect(button).toHaveClass('disabled:bg-muted', 'disabled:text-muted-foreground');
    expect(button.className).not.toContain('disabled:opacity-50');
  });
});
