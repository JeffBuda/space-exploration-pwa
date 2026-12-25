import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextStepPill, type NextStepProps } from './NextStepPill';

function stepWith(over: Partial<NextStepProps> = {}): NextStepProps {
  return {
    title: 'Scan Cantor b',
    detail: 'New: Fe',
    explanation: 'Orbit Cantor b and run a surface scan to reveal what elements it holds.',
    missionConnection: 'Every scan fills in the Codex and unlocks mining targets.',
    primaryLabel: 'Scan body',
    onPress: vi.fn(),
    ...over,
  };
}

describe('NextStepPill', () => {
  it('is a 44px Next? pill that names the step for screen readers', () => {
    render(<NextStepPill step={stepWith()} />);
    const pill = screen.getByRole('button', { name: 'Next step: Scan Cantor b' });
    expect(pill).toHaveTextContent('Next?');
    expect(pill.className).toContain('min-h-[44px]');
    expect(pill.className).toContain('min-w-[44px]');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a modal on tap and runs the step on its primary action', async () => {
    const step = stepWith();
    render(<NextStepPill step={step} />);
    await userEvent.click(screen.getByTestId('hud-next-button'));
    expect(step.onPress).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Scan Cantor b');
    expect(dialog).toHaveTextContent('New: Fe');
    expect(dialog).toHaveTextContent('Orbit Cantor b');
    expect(dialog).toHaveTextContent('Why it matters: Every scan fills in the Codex');
    await userEvent.click(screen.getByRole('button', { name: 'Scan body' }));
    expect(step.onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('labels the primary action Go when the step names none', async () => {
    render(<NextStepPill step={stepWith({ primaryLabel: undefined })} />);
    await userEvent.click(screen.getByTestId('hud-next-button'));
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });

  it('closes with Not now without running the step', async () => {
    const step = stepWith();
    render(<NextStepPill step={step} />);
    await userEvent.click(screen.getByTestId('hud-next-button'));
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(step.onPress).not.toHaveBeenCalled();
  });

  it('explains a step with nowhere to go, with no primary button and a Got it close', async () => {
    render(
      <NextStepPill
        step={stepWith({ onPress: undefined, title: 'Mine Fe', detail: 'Hold the tap' })}
      />
    );
    await userEvent.click(screen.getByTestId('hud-next-button'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Mine Fe');
    expect(screen.queryByRole('button', { name: 'Scan body' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
