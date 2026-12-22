import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { PyBotMode } from '@/engine/gameStateMachine.types';
import { pybotPillViewFromSlice } from '@/lib/pybotView';
import { PyBotStatusPill } from './PyBotStatusPill';

function pillView(mode: PyBotMode, extra: Partial<typeof INITIAL_PYBOT_SLICE> = {}) {
  return pybotPillViewFromSlice({
    ...INITIAL_PYBOT_SLICE,
    mode,
    scriptId: 'starter-miner',
    scriptName: 'Starter Miner',
    counters: { runs: 12, commandsSent: 4 },
    ...extra,
  });
}

describe('PyBotStatusPill', () => {
  it('renders IDLE badge, script name, and detail with no action button', () => {
    const view = pillView('IDLE');
    render(view && <PyBotStatusPill view={view} onAction={vi.fn()} />);
    expect(screen.getByTestId('pybot-status-pill')).toBeInTheDocument();
    expect(screen.getByText('AUTOPYLOT IDLE')).toBeInTheDocument();
    expect(screen.getByText('Starter Miner')).toBeInTheDocument();
    expect(screen.getByText('4 commands sent')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders RUNNING state with a 44px Pause button that emits pause', () => {
    const view = pillView('ACTIVE');
    const onAction = vi.fn();
    render(view && <PyBotStatusPill view={view} onAction={onAction} />);
    expect(screen.getByText('AUTOPYLOT RUNNING')).toBeInTheDocument();
    expect(screen.getByText(/Runs: 12/)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Pause AutoPylot' });
    expect(button.className).toContain('min-h-[44px]');
    fireEvent.click(button);
    expect(onAction).toHaveBeenCalledWith('pause');
  });

  it('renders PAUSED state with Resume button that emits resume', () => {
    const view = pillView('PAUSED');
    const onAction = vi.fn();
    render(view && <PyBotStatusPill view={view} onAction={onAction} />);
    expect(screen.getByText('AUTOPYLOT PAUSED')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resume AutoPylot' }));
    expect(onAction).toHaveBeenCalledWith('resume');
  });

  it('renders FAULT state with fault detail and Resume button', () => {
    const view = pillView('FAULT', {
      fault: {
        kind: 'ZeroDivisionError',
        line: 9,
        col: 4,
        message: 'division by zero',
        stack: [],
        memoryKeys: [],
      },
    });
    const onAction = vi.fn();
    render(view && <PyBotStatusPill view={view} onAction={onAction} />);
    expect(screen.getByText('AUTOPYLOT FAULT')).toBeInTheDocument();
    expect(screen.getByText(/ZeroDivisionError L9: division by zero/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resume AutoPylot' }));
    expect(onAction).toHaveBeenCalledWith('resume');
  });

  it('stops pointerDown propagation so map panning does not start', () => {
    const view = pillView('ACTIVE');
    const parentPointerDown = vi.fn();
    render(
      <div onPointerDown={parentPointerDown}>
        {view ? <PyBotStatusPill view={view} onAction={vi.fn()} /> : null}
      </div>
    );
    fireEvent.pointerDown(screen.getByTestId('pybot-status-pill'));
    expect(parentPointerDown).not.toHaveBeenCalled();
  });
});
