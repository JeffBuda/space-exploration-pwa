import { useCallback, useMemo, useState } from 'react';
import type { SimState } from '@/engine/minigames/minigame.sim.types';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { useMinigameRunner } from '@/hooks/useMinigameRunner';
import { browserFrameSource, type FrameSource } from '@/lib/frameSource';
import { noop } from '@/lib/noop';
import {
  NO_SINK,
  type MinigameContainerProps,
  type MinigameStage,
  type MinigameView,
} from './hostTypes';

const HELD_FRAMES: FrameSource = { subscribe: () => noop };

export interface MinigameHostProps<C, S extends SimState, I, K> extends MinigameContainerProps {
  readonly view: MinigameView<C, S, I, K>;
}

function stageOf(started: boolean, finished: boolean): MinigameStage {
  if (!started) return 'ready';
  return finished ? 'done' : 'playing';
}

/**
 * MinigameHost — plays a game's sim locally at a fixed step, hands every finished log to the
 * sink, and submits it to the reducer at the finish (decision 6), which replays it and is the
 * only judge. Mounting the host starts the clock: the stage shell holds it unmounted through
 * Instructions, and the sandbox mounts it straight into play.
 */
export function MinigameHost<C, S extends SimState, I, K>({
  view,
  kind,
  runKey,
  dispatch,
  setup,
  frames = browserFrameSource,
  sink = NO_SINK,
  stakes = '',
  bodyName,
  safety,
}: MinigameHostProps<C, S, I, K>) {
  const [started, setStarted] = useState(true);
  const [finished, setFinished] = useState(false);
  const params = useMemo(() => setup?.params ?? {}, [setup]);
  const config = useMemo(
    () => view.configFor(runKey, params, setup?.course),
    [view, runKey, params, setup]
  );
  const onFinish = useCallback(
    (log: MinigameLog) => {
      setFinished(true);
      sink.record({ kind, key: runKey, params, course: setup?.course, log });
      dispatch({ type: 'MINIGAME_SUBMIT', payload: { log } });
    },
    [dispatch, sink, kind, runKey, params, setup]
  );
  const runner = useMinigameRunner({
    sim: view.sim,
    config,
    onFinish,
    frames: started ? frames : HELD_FRAMES,
  });
  const stage = stageOf(started, finished);
  const controls = view.useControls(runner.input, stage === 'playing');
  const onStart = useCallback(() => {
    setStarted(true);
  }, []);
  return (
    <view.View
      config={config}
      stage={stage}
      onStart={onStart}
      stakes={stakes}
      bodyName={bodyName}
      safety={safety}
      state={runner.state}
      controls={controls}
      onStep={runner.onStep}
    />
  );
}
