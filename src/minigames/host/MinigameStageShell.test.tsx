import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { Params, PendingMinigameResult } from '@/engine/minigames/minigame.types';
import { createMinigameUi } from './createMinigameUi';
import { MinigameStageShell, type StageRenderer } from './MinigameStageShell';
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
    startLabel: 'Run toy',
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

const renderStage: StageRenderer = (content, dock) => (
  <div data-stage-dock={dock ? 'yes' : 'no'}>
    {content}
    {dock}
  </div>
);

function setup(
  pendingResult: PendingMinigameResult | null = null,
  dispatch: ReturnType<typeof vi.fn<GameDispatch>> = vi.fn<GameDispatch>(),
  params?: Params,
  viewUi = ui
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
      ui={viewUi}
      container={container}
      pendingResult={pendingResult}
      lastAssist={null}
      renderStage={renderStage}
    />
  );
  return { ...view, dispatch };
}

describe('MinigameStageShell', () => {
  it("opens on Instructions with its CTA dock and exactly the game's start verb + Flip a Quark", () => {
    setup();
    expect(screen.getByTestId('minigame-instructions')).toHaveTextContent('Toy Run');
    expect(screen.getByText('Losing costs a toy.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run toy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Flip a Quark/ })).toBeInTheDocument();
    expect(document.querySelector('[data-stage-dock="yes"]')).not.toBeNull();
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

  it('falls back to Play when the descriptor carries no start verb', () => {
    const fallbackUi = createMinigameUi(
      {
        ...toyView,
        instructions: { title: 'Toy Run', body: ['Steer the toy.'] },
      },
      { roll: (threshold = 50) => `Flip a Quark (${threshold}+ wins)` }
    );
    setup(null, vi.fn<GameDispatch>(), undefined, fallbackUi);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('the start verb mounts the run with no dock and no exit', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Run toy' }));
    expect(screen.getByText('the toy run is RUN')).toBeInTheDocument();
    expect(document.querySelector('[data-stage-dock="no"]')).not.toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it("Results headlines the game's summary line; a loss continues", async () => {
    const dispatch = vi.fn<GameDispatch>();
    setup(
      {
        result: { kind: 'CORE_IGNITION', context: '', won: false, finalMode: 'FAILED' },
        outcome: { finalState: { mode: 'DONE', step: 42 } },
      },
      dispatch
    );
    const results = screen.getByTestId('minigame-results');
    expect(screen.getByRole('status')).toHaveTextContent('FAILED');
    expect(results).toHaveAttribute('data-result', 'lost');
    expect(results).toHaveTextContent('Toy steps recorded: 42.');
    expect(results).toHaveTextContent('FAILED');
    expect(document.querySelector('[data-stage-dock="no"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
  });

  it('a live win claims and continues; a practice win only continues', async () => {
    const heldWin: PendingMinigameResult = {
      result: { kind: 'CORE_IGNITION', context: '', won: true, finalMode: 'DONE' },
      outcome: { finalState: { mode: 'DONE', step: 42 } },
    };
    const live = setup(heldWin);
    expect(screen.getByRole('button', { name: 'Claim and continue' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Claim and continue' }));
    expect(live.dispatch).toHaveBeenCalledWith({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    live.unmount();
    setup({ ...heldWin, practice: { origin: 'STAR_SYSTEM_HUB' } });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Claim and continue' })).not.toBeInTheDocument();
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
        renderStage={renderStage}
      />
    );
    expect(screen.getByTestId('minigame-results')).toHaveTextContent(
      'Quark flipRolled 73, needed 50+'
    );
    view.unmount();
  });
});
