import { Suspense, useState, type ReactNode } from 'react';
import { Code, Dices } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import {
  ASSIST_THRESHOLD_PARAM_ID,
  type AssistRoll,
  type PendingMinigameResult,
} from '@/engine/minigames/minigame.types';
import { lookup } from '@/lib/records';
import { FaultBoundary } from '@/components/ui/FaultBoundary';
import type { HelpTutorialAck } from '@/components/layout/HelpDialog';
import { GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import { MinigameInstructions } from './MinigameInstructions';
import { MinigameResults } from './MinigameResults';
import { MinigameTutorialDialog } from './MinigameTutorialDialog';
import type { FreighterBreachFraming, MinigameContainerProps, MinigameUi } from './hostTypes';

/**
 * Renders one stage fullscreen and chromeless (no HUD, drawer or help bar in any stage): the
 * stage content, plus the stage's CTA dock where it has one (Instructions).
 */
export type StageRenderer = (content: ReactNode, dock?: ReactNode) => ReactNode;

export interface MinigameStageShellProps {
  readonly ui: MinigameUi;
  /** Everything the game's Container needs; the shell mounts it only while Playing. */
  readonly container: MinigameContainerProps;
  /** The engine-held result; while present the stage is Results. */
  readonly pendingResult: PendingMinigameResult | null;
  readonly lastAssist: AssistRoll | null;
  readonly renderStage: StageRenderer;
  /** Tutorial mode's check for this game's briefing; absent when tutorial mode is off. */
  readonly tutorial?: HelpTutorialAck;
  /** Present while the run breaches a freighter: the briefing and the result name it. */
  readonly breach?: FreighterBreachFraming;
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
    <div className="flex w-full flex-col items-center gap-2">
      <ActionButton variant="default" className="min-h-[48px] w-full" onClick={onPlay}>
        {startLabel}
      </ActionButton>
      <ActionButton variant="secondary" className="min-h-[48px] w-full" onClick={onFlip}>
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
function resultsAckLabel(pending: PendingMinigameResult, breach?: FreighterBreachFraming): string {
  const claims = pending.result.won && pending.practice === undefined && breach === undefined;
  return claims ? 'Claim and continue' : 'Continue';
}

/** The result's headline for a breach run, ahead of the game's own lines. */
function breachNarrative(won: boolean, botName: string): string {
  return won
    ? `${botName} is hacked. Its script is now yours to edit.`
    : `The transponder held. ${botName} is still locked.`;
}

/**
 * The acknowledge button sits in the content column, right under the result, rather than pinned to
 * the screen's bottom edge: a player tapping fast near a game's controls must not land on it by
 * accident when the Results screen replaces the game. A won breach adds a button for the bot's code.
 */
function ResultsAction({
  label,
  onOk,
  openCode,
}: {
  readonly label: string;
  readonly onOk: () => void;
  readonly openCode?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 pb-4">
      {openCode ? (
        <ActionButton variant="default" className="min-h-[48px] w-full" onClick={openCode}>
          <Code className="mr-2 h-4 w-4 shrink-0" />
          Open bot code
        </ActionButton>
      ) : null}
      <ActionButton
        variant={openCode ? 'secondary' : 'default'}
        className="min-h-[48px] w-full"
        onClick={onOk}
      >
        {label}
      </ActionButton>
    </div>
  );
}

/**
 * MinigameStageShell — owns the three stages of a run (Instructions → Playing → Results) around
 * the shared Screen. All three are chromeless fullscreen: Instructions carries its CTA stack in a
 * dock, Results its single button under the result, and Playing has no dock and no exit. Results appears only from the engine-held
 * `pendingResult`; the verdict is read, never recomputed here.
 */
export function MinigameStageShell(props: MinigameStageShellProps) {
  const { container, renderStage } = props;
  const faultDock = (
    <div className="flex w-full flex-col items-center gap-2">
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
    <FaultBoundary fallback={renderStage(<GameFault />, faultDock)}>
      <Suspense fallback={renderStage(<LoadingGame />)}>
        <StageInner {...props} />
      </Suspense>
    </FaultBoundary>
  );
}

function ResultsStage({
  ui,
  container,
  pendingResult,
  lastAssist,
  breach,
}: Pick<MinigameStageShellProps, 'ui' | 'container' | 'lastAssist' | 'breach'> & {
  readonly pendingResult: PendingMinigameResult;
}) {
  const lines = ui.summarizeHeld(pendingResult, container.stakes ?? '');
  const won = pendingResult.result.won;
  return (
    <>
      <MinigameResults
        result={pendingResult.result}
        lastAssist={lastAssist}
        lines={breach ? [breachNarrative(won, breach.botName), ...lines] : lines}
        steps={heldSteps(pendingResult)}
      />
      <ResultsAction
        label={resultsAckLabel(pendingResult, breach)}
        onOk={() => container.dispatch({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' })}
        openCode={won ? breach?.onOpenCode : undefined}
      />
    </>
  );
}

function StageInner({
  ui,
  container,
  pendingResult,
  lastAssist,
  renderStage,
  tutorial,
  breach,
}: MinigameStageShellProps) {
  const descriptor = ui.useInstructionsFor({
    runKey: container.runKey,
    setup: container.setup,
    bodyName: container.bodyName,
    safety: container.safety,
    stakes: container.stakes ?? '',
    freighter: breach?.botName,
  });
  const [started, setStarted] = useState(false);
  const { dispatch } = container;
  if (pendingResult) {
    return renderStage(
      <ResultsStage
        ui={ui}
        container={container}
        pendingResult={pendingResult}
        lastAssist={lastAssist}
        breach={breach}
      />
    );
  }
  if (!started) {
    return renderStage(
      <>
        <MinigameInstructions descriptor={descriptor} />
        {tutorial ? <MinigameTutorialDialog descriptor={descriptor} tutorial={tutorial} /> : null}
      </>,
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
  return renderStage(<ui.Container {...container} />);
}
