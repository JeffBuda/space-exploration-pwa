import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { Params, PendingMinigameResult } from '@/engine/minigames/minigame.types';
import { createMinigameUi } from './createMinigameUi';
import { MinigameStageShell, type StageChromeRenderer } from './MinigameStageShell';
import type { MinigameContainerProps, MinigameView, MinigameViewProps } from './hostTypes';
import type { SimState } from '@/engine/minigames/minigame.sim.types';

interface ToyConfig {
  readonly stop: number;
}
interface ToyState extends SimState {
  readonly mode: 'RUN' | 'DONE';
}

function ToyPlayView({ state }: MinigameViewProps<ToyConfig, ToyState, null>) {
  return <p>the toy run is {state.mode}</p>;
}

const toyView: MinigameView<ToyConfig, ToyState, number, null> = {
  sim: {
    maxSteps: 100,
    inputBudget: { maxEvents: 4, arity: 1 },
    transitions: [],
    init: () => ({ mode: 'RUN', step: 0 }),
    step: (_config, state) => ({ mode: 'DONE', step: state.step + 1 }),
    isTerminal: (state) => state.mode === 'DONE',
    isWin: (state) => state.mode === 'DONE',
    decodeInput: (raw) => raw[0] ?? null,
    encodeInput: (input) => [input],
  },
  instructions: {
    title: 'Toy Run',
    stakes: 'Losing costs a toy.',
    body: ['Steer the toy to the finish inside the window.'],
    controls: 'Tap the toy.',
  },
  summarizeResult: (_result, finalState) =>
    typeof finalState === 'object' && finalState !== null && 'step' in finalState
      ? [`Toy steps recorded: ${String(finalState.step)}.`]
      : [],
  configFor: () => ({ stop: 3 }),
  useControls: () => null,
  View: ToyPlayView,
};

const ui = createMinigameUi(toyView, {
  roll: (threshold = 50) => `Flip a Quark (${threshold}+ wins)`,
});

const renderChrome: StageChromeRenderer = (chrome, content, dock) => (
  <div data-chrome={chrome}>
    {content}
    {dock}
  </div>
);

function setup(
  pendingResult: PendingMinigameResult | null = null,
  dispatch: ReturnType<typeof vi.fn<GameDispatch>> = vi.fn<GameDispatch>(),
  params?: Params
) {
  const container: MinigameContainerProps = {
    kind: 'TOY',
    runKey: 'toy::1',
    dispatch,
    ...(params ? { setup: { params } } : {}),
    bodyName: 'Toyland',
    safety: 'Safe',
  };
  const view = render(
    <MinigameStageShell
      ui={ui}
      container={container}
      pendingResult={pendingResult}
      lastAssist={null}
      renderChrome={renderChrome}
    />
  );
  return { ...view, dispatch };
}

describe('MinigameStageShell', () => {
  it('opens on Instructions with full chrome and exactly Play + Flip a Quark', () => {
    setup();
    expect(screen.getByTestId('minigame-instructions')).toHaveTextContent('Toy Run');
    expect(screen.getByText('Losing costs a toy.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
    expect(document.querySelector('[data-chrome="full"]')).not.toBeNull();
    expect(screen.queryByText(/the toy run is/)).not.toBeInTheDocument();
  });

  it('the Flip label promises the threshold the run will roll against', () => {
    setup(null, vi.fn<GameDispatch>(), { assistThresholdPercent: 75 });
    expect(screen.getByRole('button', { name: 'Flip a Quark (75+ wins)' })).toBeInTheDocument();
  });

  it('Flip dispatches MINIGAME_ASSIST without mounting the sim', async () => {
    const { dispatch } = setup();
    await userEvent.click(screen.getByRole('button', { name: /Flip a Quark/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'MINIGAME_ASSIST' });
    expect(screen.queryByText(/the toy run is/)).not.toBeInTheDocument();
  });

  it('Play mounts the run chromeless with no dock and no exit', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByText('the toy run is RUN')).toBeInTheDocument();
    expect(document.querySelector('[data-chrome="none"]')).not.toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('Results reads the held result, shows the flip line and per-game lines, OK acknowledges', async () => {
    const dispatch = vi.fn<GameDispatch>();
    setup(
      {
        result: { kind: 'CORE_IGNITION', context: '', won: false, finalMode: 'FAILED' },
        outcome: { finalState: { mode: 'DONE', step: 42 } },
      },
      dispatch
    );
    const results = screen.getByTestId('minigame-results');
    expect(results).toHaveTextContent('You lost');
    expect(results).toHaveTextContent('Outcome: Failed');
    expect(results).toHaveTextContent('Toy steps recorded: 42.');
    expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
  });

  it('shows the Quark flip roll against its threshold for a flipped run', () => {
    const view = render(
      <MinigameStageShell
        ui={ui}
        container={{
          kind: 'TOY',
          runKey: 'toy::1',
          dispatch: vi.fn<GameDispatch>(),
          bodyName: 'Toyland',
          safety: 'Safe',
        }}
        pendingResult={{
          result: { kind: 'CORE_IGNITION', context: '', won: true, finalMode: 'ASSIST' },
          outcome: { assisted: true },
        }}
        lastAssist={{ roll: 73, threshold: 50, succeeded: true }}
        renderChrome={renderChrome}
      />
    );
    expect(screen.getByTestId('minigame-results')).toHaveTextContent(
      'Quark flip: rolled 73, needed 50+.'
    );
    view.unmount();
  });
});
