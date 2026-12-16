import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { autobotPillView } from '@/lib/autobotView';
import { buildCopilotState } from '@/test/copilotFixture';
import { INITIAL_AUTOBOT_CHARTER } from '@/engine/autobotCharter';
import type { AutoBotMode } from '@/engine/gameStateMachine.types';
import { AutobotPill } from './AutobotPill';

function pillView(mode: AutoBotMode) {
  const state = buildCopilotState({
    autobot: {
      ...INITIAL_AUTOBOT_CHARTER,
      mode,
      objective: 'SURVEY_SYSTEMS',
      targetSystemCount: 3,
      statusReason: 'Charging solar energy to maintain reserve',
    },
  });
  return autobotPillView(state);
}

describe('AutobotPill', () => {
  it('shows the active title, progress and reason, and pauses on tap', () => {
    const view = pillView('ACTIVE');
    const onAction = vi.fn();
    render(view && <AutobotPill view={view} onAction={onAction} />);
    expect(screen.getByTestId('autobot-pill')).toBeTruthy();
    expect(screen.getByText('AUTOBOT ACTIVE')).toBeTruthy();
    expect(screen.getByText(/Survey systems/)).toBeTruthy();
    expect(screen.getByText('Charging solar energy to maintain reserve')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pause AutoBot' }));
    expect(onAction).toHaveBeenCalledWith('pause');
  });

  it('shows AUTOBOT HOLD while holding, and resumes on tap', () => {
    const view = pillView('HOLDING');
    const onAction = vi.fn();
    render(view && <AutobotPill view={view} onAction={onAction} />);
    expect(screen.getByText('AUTOBOT HOLD')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Resume AutoBot' }));
    expect(onAction).toHaveBeenCalledWith('resume');
  });

  it('shows AUTOBOT PAUSED while paused', () => {
    const view = pillView('PAUSED');
    render(view && <AutobotPill view={view} onAction={vi.fn()} />);
    expect(screen.getByText('AUTOBOT PAUSED')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume AutoBot' })).toBeTruthy();
  });

  it('gives the button a 44px-class hit target', () => {
    const view = pillView('ACTIVE');
    render(view && <AutobotPill view={view} onAction={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Pause AutoBot' });
    expect(button.className).toContain('min-h-[44px]');
  });
});

describe('autobotPillView', () => {
  it.each(['IDLE', 'COMPLETED'] as const)('is null while %s', (mode) => {
    expect(pillView(mode)).toBeNull();
  });
});
