import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MinigameSim, SimState } from '@/engine/minigames/minigame.sim.types';
import { createFakeFrames } from '@/test/fakeFrames';
import { MinigameHost } from './MinigameHost';
import type {
  MinigameAttempt,
  MinigameContainerProps,
  MinigameView,
  MinigameViewProps,
} from './hostTypes';

interface ToyConfig {
  readonly key: string;
  readonly stop: number;
  readonly course: string;
}
interface ToyState extends SimState {
  readonly mode: 'RUN' | 'DONE';
}

const toySim: MinigameSim<ToyConfig, ToyState, number> = {
  maxSteps: 100,
  inputBudget: { maxEvents: 4, arity: 1 },
  transitions: [],
  init: () => ({ mode: 'RUN', step: 0 }),
  step: (config, state) =>
    state.step + 1 >= config.stop
      ? { mode: 'DONE', step: state.step + 1 }
      : { mode: 'RUN', step: state.step + 1 },
  isTerminal: (state) => state.mode === 'DONE',
  isWin: (state) => state.mode === 'DONE',
  decodeInput: (raw) => raw[0] ?? null,
  encodeInput: (input) => [input],
};

function ToyScreen({ config, state }: MinigameViewProps<ToyConfig, ToyState, null>) {
  return (
    <p>
      {config.key}|{String(config.stop)}|{config.course}|{state.mode}
    </p>
  );
}

const toyView: MinigameView<ToyConfig, ToyState, number, null> = {
  sim: toySim,
  instructions: { title: 'Toy', body: ['Play the toy.'] },
  summarizeResult: () => [],
  configFor: (key, params, course) => ({
    key,
    stop: params.stop ?? 3,
    course: course?.kind ?? 'none',
  }),
  useControls: () => null,
  View: ToyScreen,
};

const FRAME_MS = 17;

function setup(props: Partial<MinigameContainerProps> = {}) {
  const frames = createFakeFrames();
  const dispatch = vi.fn();
  const record = vi.fn<(attempt: MinigameAttempt) => void>();
  const ui = (runKey: string) => (
    <MinigameHost
      view={toyView}
      kind="TOY"
      runKey={runKey}
      dispatch={dispatch}
      frames={frames}
      sink={{ record }}
      stakes=""
      bodyName=""
      safety="Safe"
      {...props}
    />
  );
  const view = render(ui('a'));
  const play = (count: number) =>
    act(() => {
      for (let i = 0; i <= count; i += 1) frames.emit(i * FRAME_MS);
    });
  return { ...view, ui, dispatch, record, play };
}

describe('MinigameHost', () => {
  it('seeds the view from the run key, the params and the course', () => {
    setup({ setup: { params: { stop: 5 }, course: { kind: 'TOY' } } });
    expect(screen.getByText('a|5|TOY|RUN')).toBeInTheDocument();
  });

  it('falls back to the defaults when the run has no setup', () => {
    setup();
    expect(screen.getByText('a|3|none|RUN')).toBeInTheDocument();
  });

  it('records the finished attempt in the sink, then submits its log once', () => {
    const { dispatch, record, play } = setup();
    play(10);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 3, events: [] } },
    });
    expect(record).toHaveBeenCalledWith({
      kind: 'TOY',
      key: 'a',
      params: {},
      course: undefined,
      log: { steps: 3, events: [] },
    });
  });

  it('submits nothing while the run is still going', () => {
    const { dispatch, record, play } = setup();
    play(1);
    expect(dispatch).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('works without a sink', () => {
    const { dispatch, play } = setup({ sink: undefined });
    play(10);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });
});
