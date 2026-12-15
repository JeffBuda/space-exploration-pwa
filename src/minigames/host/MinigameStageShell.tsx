import { Suspense, useState, type ReactNode } from 'react';
import { Dices } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import {
  ASSIST_THRESHOLD_PARAM_ID,
  type AssistRoll,
  type PendingMinigameResult,
} from '@/engine/minigames/minigame.types';
import { lookup } from '@/lib/records';
import { FaultBoundary } from '@/components/ui/FaultBoundary';
import { GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import { MinigameInstructions } from './MinigameInstructions';
import { MinigameResults } from './MinigameResults';
import type { MinigameContainerProps, MinigameUi } from './hostTypes';

/** How much shell chrome surrounds the stage content: normal chrome, or chromeless fullscreen play. */
export type StageChrome = 'full' | 'none';

/** Renders one stage inside the shared Screen: 'full' with the stage's CTA dock, 'none' bare. */
export type StageChromeRenderer = (
  chrome: StageChrome,
  content: ReactNode,
  dock?: ReactNode
) => ReactNode;

export interface MinigameStageShellProps {
  readonly ui: MinigameUi;
  /** Everything the game's Container needs; the shell mounts it only while Playing. */
  readonly container: MinigameContainerProps;
  /** The engine-held result; while present the stage is Results. */
  readonly pendingResult: PendingMinigameResult | null;
  readonly lastAssist: AssistRoll | null;
  readonly renderChrome: StageChromeRenderer;
}

/** The played run's step count from a held final state, when it carries one. */
function heldSteps(held: PendingMinigameResult): number | undefined {
  const { finalState } = held.outcome;
  if (typeof finalState !== 'object' || finalState === null || !('step' in finalState)) {
    return undefined;
  }
  const { step } = finalState;
  return typeof step === 'number' ? step : undefined;
}

function InstructionsDock({
  startLabel,
  rollText,
  onPlay,
  onFlip,
}: {
  readonly startLabel: string;
  readonly rollText: string;
  readonly onPlay: () => void;
  readonly onFlip: () => void;
}) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton variant="default" className="w-full" onClick={onPlay}>
        {startLabel}
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onFlip}>
        <Dices className="mr-2 h-4 w-4 shrink-0" />
        {rollText}
      </ActionButton>
    </div>
  );
}

/**
 * What acknowledging the held result does next, from its semantics alone: a live win
 * applies its outcome (claimed on acknowledgement), while a loss or a practice run has
 * nothing to claim — the ship simply continues (a practice run back to its origin).
 */
function resultsAckLabel(pending: PendingMinigameResult): string {
  return pending.result.won && pending.practice === undefined ? 'Claim and continue' : 'Continue';
}

function ResultsDock({ label, onOk }: { readonly label: string; readonly onOk: () => void }) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton variant="default" className="w-full" onClick={onOk}>
        {label}
      </ActionButton>
    </div>
  );
}

/**
 * MinigameStageShell — owns the three stages of a run (Instructions → Playing → Results) around
 * the shared Screen. Instructions and Results wear normal chrome with their CTA stack; Playing is
 * chromeless fullscreen with no dock and no exit. Results appears only from the engine-held
 * `pendingResult`; the verdict is read, never recomputed here.
 */
export function MinigameStageShell(props: MinigameStageShellProps) {
  const { container, renderChrome } = props;
  const faultDock = (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="secondary"
        className="w-full"
        onClick={() => container.dispatch({ type: 'MINIGAME_ASSIST' })}
      >
        <Dices className="mr-2 h-4 w-4 shrink-0" />
        Flip a Quark
      </ActionButton>
    </div>
  );
  return (
    <FaultBoundary fallback={renderChrome('full', <GameFault />, faultDock)}>
      <Suspense fallback={renderChrome('full', <LoadingGame />)}>
        <StageInner {...props} />
      </Suspense>
    </FaultBoundary>
  );
}

function StageInner({
  ui,
  container,
  pendingResult,
  lastAssist,
  renderChrome,
}: MinigameStageShellProps) {
  const descriptor = ui.useInstructionsFor({
    runKey: container.runKey,
    setup: container.setup,
    bodyName: container.bodyName,
    safety: container.safety,
    stakes: container.stakes ?? '',
  });
  const [started, setStarted] = useState(false);
  const { dispatch } = container;
  if (pendingResult) {
    return renderChrome(
      'full',
      <MinigameResults
        result={pendingResult.result}
        lastAssist={lastAssist}
        lines={ui.summarizeHeld(pendingResult, container.stakes ?? '')}
        steps={heldSteps(pendingResult)}
      />,
      <ResultsDock
        label={resultsAckLabel(pendingResult)}
        onOk={() => dispatch({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' })}
      />
    );
  }
  if (!started) {
    return renderChrome(
      'full',
      <MinigameInstructions descriptor={descriptor} />,
      <InstructionsDock
        startLabel={descriptor.startLabel ?? 'Play'}
        rollText={ui.rollText(
          container.setup?.params
            ? lookup(container.setup.params, ASSIST_THRESHOLD_PARAM_ID)
            : undefined
        )}
        onPlay={() => {
          setStarted(true);
        }}
        onFlip={() => dispatch({ type: 'MINIGAME_ASSIST' })}
      />
    );
  }
  return renderChrome('none', <ui.Container {...container} />);
}
