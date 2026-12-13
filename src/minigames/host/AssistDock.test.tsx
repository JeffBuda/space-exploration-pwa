import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AssistDock } from './AssistDock';

describe('AssistDock', () => {
  it('has the d100 roll as its one button when the game cannot be called off', async () => {
    const onAcceptD100Roll = vi.fn();
    const onAbort = vi.fn();
    render(
      <AssistDock
        text={{ roll: () => 'Roll it' }}
        onAcceptD100Roll={onAcceptD100Roll}
        onAbort={onAbort}
      />
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
    expect(onAbort).not.toHaveBeenCalled();
  });

  it('labels the roll at the tuned threshold it is given', () => {
    render(
      <AssistDock
        text={{ roll: (threshold = 50) => `Roll ${threshold}+` }}
        onAcceptD100Roll={vi.fn()}
        onAbort={vi.fn()}
        assistThreshold={75}
      />
    );
    expect(screen.getByRole('button', { name: 'Roll 75+' })).toBeInTheDocument();
  });

  it('adds an abort button when the game can be called off', async () => {
    const onAcceptD100Roll = vi.fn();
    const onAbort = vi.fn();
    render(
      <AssistDock
        text={{ roll: () => 'Roll it', abort: 'Back off' }}
        onAcceptD100Roll={onAcceptD100Roll}
        onAbort={onAbort}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back off' }));
    expect(onAbort).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Roll it' }));
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
  });
});
