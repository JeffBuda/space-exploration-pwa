import { useCallback, useMemo, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { GameAction } from '@/engine/gameStateMachine.types';
import {
  ASSIST_THRESHOLD_PARAM_ID,
  type AssistRoll,
  type Course,
  type MinigameLog,
  type MinigameVerdict,
  type Params,
  type RunSetup,
} from '@/engine/minigames/minigame.types';
import type { FrameSource } from '@/lib/frameSource';
import { lookup } from '@/lib/records';
import type { MinigameLogSink, MinigameUi } from './hostTypes';
import { SandboxVerdict, type SandboxOutcome } from './SandboxVerdict';

/** The engine half of a game the sandbox uses: a game's `MinigameBinding` fits it. */
export interface SandboxBinding {
  readonly kind: string;
  readonly judge: (key: string, log: unknown, setup?: RunSetup) => MinigameVerdict;
  readonly solve: (key: string, setup?: RunSetup) => MinigameLog;
  readonly assistRoll: (key: string, setup?: RunSetup) => AssistRoll;
}

/** What the sandbox needs of a game: its judge and oracle, and the screen that plays it. */
export interface SandboxGame {
  readonly binding: SandboxBinding;
  readonly ui: MinigameUi;
  /** The course facts of the run (what a landing's body is); absent means the defaults. */
  readonly course?: Course;
  readonly bodyName?: string;
  readonly safety?: 'Safe' | 'Unsafe';
}

export interface MinigameSandboxProps {
  readonly game: SandboxGame;
  /** Seeds the course: the same seed is the same run. */
  readonly seed: string;
  /** Parameter values already clamped to the game's specs. */
  readonly params: Params;
  readonly frames?: FrameSource;
  readonly sink?: MinigameLogSink;
}

function useSandboxRun({ game, seed, params }: MinigameSandboxProps) {
  const [attempt, setAttempt] = useState(1);
  const [outcome, setOutcome] = useState<SandboxOutcome | null>(null);
  const { binding, course } = game;
  const key = `sandbox::${binding.kind}::${seed}::${String(attempt)}`;
  const setup = useMemo(() => ({ params, course }), [params, course]);
  const dispatch = useCallback(
    (action: GameAction) => {
      if (action.type === 'MINIGAME_SUBMIT') {
        const verdict = binding.judge(key, action.payload.log, setup);
        setOutcome({ kind: 'judged', verdict, oracle: false });
      } else if (action.type === 'MINIGAME_ASSIST') {
        setOutcome({ kind: 'assist', roll: binding.assistRoll(key, setup) });
      } else if (action.type === 'MINIGAME_ABORT') {
        setOutcome({ kind: 'abandoned' });
      }
    },
    [binding, key, setup]
  );
  const autoplay = useCallback(() => {
    const verdict = binding.judge(key, binding.solve(key, setup), setup);
    setOutcome({ kind: 'judged', verdict, oracle: true });
  }, [binding, key, setup]);
  const again = useCallback(() => {
    setAttempt((n) => n + 1);
    setOutcome(null);
  }, []);
  return { key, setup, outcome, dispatch, autoplay, again };
}

/**
 * MinigameSandbox — plays one game outside the app: no reducer, no shell, no save. The game's own
 * container runs it, and its finished log goes to the game's own judge, the one the reducer calls.
 */
export function MinigameSandbox(props: MinigameSandboxProps) {
  const { game, frames, sink, params } = props;
  const run = useSandboxRun(props);
  const { Container, Dock } = game.ui;
  return (
    <div className="flex flex-col">
      <Container
        key={run.key}
        kind={game.binding.kind}
        runKey={run.key}
        dispatch={run.dispatch}
        setup={run.setup}
        frames={frames}
        sink={sink}
        bodyName={game.bodyName ?? 'Sandbox'}
        safety={game.safety ?? 'Safe'}
      />
      {run.outcome ? <SandboxVerdict outcome={run.outcome} /> : null}
      <div className="flex flex-col gap-2 p-3">
        <Dock
          assistThreshold={lookup(params, ASSIST_THRESHOLD_PARAM_ID)}
          onAcceptD100Roll={() => {
            run.dispatch({ type: 'MINIGAME_ASSIST' });
          }}
          onAbort={() => {
            run.dispatch({ type: 'MINIGAME_ABORT' });
          }}
        />
        <ActionButton variant="outline" onClick={run.autoplay}>
          Autoplay (oracle)
        </ActionButton>
        <ActionButton variant="ghost" onClick={run.again}>
          New attempt
        </ActionButton>
      </div>
    </div>
  );
}
