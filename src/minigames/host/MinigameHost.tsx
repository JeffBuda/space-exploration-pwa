import { useCallback, useMemo } from 'react';
import type { SimState } from '@/engine/minigames/minigame.sim.types';
import type { MinigameLog } from '@/engine/minigames/minigame.types';
import { useMinigameRunner } from '@/hooks/useMinigameRunner';
import { NO_SINK, type MinigameContainerProps, type MinigameView } from './hostTypes';

export interface MinigameHostProps<C, S extends SimState, I, K> extends MinigameContainerProps {
  readonly view: MinigameView<C, S, I, K>;
}

/**
 * MinigameHost — plays a game's sim locally at a fixed step, hands every finished log to the
 * sink, and submits it to the reducer, which replays it and is the only judge.
 */
export function MinigameHost<C, S extends SimState, I, K>({
  view,
  runKey,
  dispatch,
  setup,
  frames,
  sink = NO_SINK,
  stakes,
}: MinigameHostProps<C, S, I, K>) {
  const params = useMemo(() => setup?.params ?? {}, [setup]);
  const config = useMemo(
    () => view.configFor(runKey, params, setup?.course),
    [view, runKey, params, setup]
  );
  const onFinish = useCallback(
    (log: MinigameLog) => {
      sink.record({ key: runKey, params, course: setup?.course, log });
      dispatch({ type: 'MINIGAME_SUBMIT', payload: { log } });
    },
    [dispatch, sink, runKey, params, setup]
  );
  const runner = useMinigameRunner({ sim: view.sim, config, onFinish, frames });
  const controls = view.useControls(runner.input);
  return (
    <view.View
      config={config}
      state={runner.state}
      controls={controls}
      stakes={stakes}
      onStep={runner.onStep}
    />
  );
}
