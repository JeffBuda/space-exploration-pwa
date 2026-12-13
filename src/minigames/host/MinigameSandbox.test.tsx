import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MinigameLog, RunSetup } from '@/engine/minigames/minigame.types';
import { ActionButton } from '@/components/elements/ActionButton';
import { createFakeFrames } from '@/test/fakeFrames';
import { MinigameSandbox, type SandboxBinding, type SandboxGame } from './MinigameSandbox';
import type { MinigameContainerProps, MinigameUi } from './hostTypes';

const WIN: MinigameLog = { steps: 2, events: [] };

function bindingOf(won: boolean): SandboxBinding {
  return {
    kind: 'TOY',
    judge: vi.fn((_key: string, _log: unknown, _setup?: RunSetup) => ({
      won,
      steps: 2,
      finalMode: won ? 'DONE' : 'FAILED',
      trace: [],
    })),
    solve: vi.fn(() => WIN),
    assistRoll: vi.fn((_key: string, _setup?: RunSetup) => ({
      roll: 61,
      threshold: 50,
      succeeded: true,
    })),
  };
}

function toyUi(seen: MinigameContainerProps[]): MinigameUi {
  return {
    Container: (props) => {
      seen.push(props);
      return (
        <ActionButton
          onClick={() => {
            props.dispatch({ type: 'MINIGAME_SUBMIT', payload: { log: WIN } });
          }}
        >
          finish the toy
        </ActionButton>
      );
    },
    Dock: ({ onAcceptD100Roll, onAbort }) => (
      <>
        <ActionButton onClick={onAcceptD100Roll}>toy roll</ActionButton>
        <ActionButton onClick={onAbort}>toy abort</ActionButton>
      </>
    ),
    rollText: (threshold = 50) => `Flip a Quark (${threshold}+ wins)`,
    useInstructionsFor: () => ({ title: 'Toy', body: ['Play the toy.'] }),
    summarizeHeld: () => [],
  };
}

function setup(won = true) {
  const seen: MinigameContainerProps[] = [];
  const binding = bindingOf(won);
  const game: SandboxGame = { binding, ui: toyUi(seen), course: { kind: 'moon' } };
  const frames = createFakeFrames();
  render(<MinigameSandbox game={game} seed="s1" params={{ power: 3 }} frames={frames} />);
  return { seen, binding, frames };
}

describe('MinigameSandbox', () => {
  it('runs the game under a key from its kind, seed and attempt, with the params and course', () => {
    const { seen } = setup();
    expect(seen[0].runKey).toBe('sandbox::TOY::s1::1');
    expect(seen[0].setup).toEqual({ params: { power: 3 }, course: { kind: 'moon' } });
    expect(seen[0].bodyName).toBe('Sandbox');
    expect(seen[0].safety).toBe('Safe');
  });

  it('judges a submitted log with the game’s own judge and shows the verdict', async () => {
    const { binding } = setup();
    expect(screen.queryByTestId('sandbox-verdict')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'finish the toy' }));
    expect(binding.judge).toHaveBeenCalledWith('sandbox::TOY::s1::1', WIN, expect.anything());
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Won');
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Your log');
  });

  it('shows a lost verdict as lost', async () => {
    setup(false);
    await userEvent.click(screen.getByRole('button', { name: 'finish the toy' }));
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Lost');
  });

  it('autoplay judges the oracle log', async () => {
    const { binding } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Autoplay (oracle)' }));
    expect(binding.solve).toHaveBeenCalled();
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Oracle log');
  });

  it('the d100 roll shows the seeded roll, and abort shows the run called off', async () => {
    const { binding } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'toy roll' }));
    expect(binding.assistRoll).toHaveBeenCalledWith('sandbox::TOY::s1::1', {
      params: { power: 3 },
      course: { kind: 'moon' },
    });
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent(
      'd100 roll 61 against a target of 50'
    );
    await userEvent.click(screen.getByRole('button', { name: 'toy abort' }));
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Called off');
  });

  it('a lost d100 roll shows as lost', async () => {
    const seen: MinigameContainerProps[] = [];
    const binding = {
      ...bindingOf(true),
      assistRoll: () => ({ roll: 3, threshold: 50, succeeded: false }),
    };
    render(<MinigameSandbox game={{ binding, ui: toyUi(seen) }} seed="s" params={{}} />);
    await userEvent.click(screen.getByRole('button', { name: 'toy roll' }));
    expect(screen.getByTestId('sandbox-verdict')).toHaveTextContent('Lost');
  });

  it('a new attempt clears the verdict and starts a new key', async () => {
    const { seen } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'finish the toy' }));
    await userEvent.click(screen.getByRole('button', { name: 'New attempt' }));
    expect(screen.queryByTestId('sandbox-verdict')).not.toBeInTheDocument();
    expect(seen.at(-1)?.runKey).toBe('sandbox::TOY::s1::2');
  });
});
