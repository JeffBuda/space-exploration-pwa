import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { IdeElement } from './element';

interface RunControlsBarProps {
  readonly isPaused: boolean;
  readonly pausedLine: number | null;
  readonly onCheck: () => void;
  readonly onTrialRun: () => void;
  readonly onDebugRun: () => void;
  readonly onDebugPause: () => void;
  readonly onStep: () => void;
  readonly onStepInto: () => void;
  readonly onNextStep: () => void;
  readonly onReset: () => void;
}

function StepButtons({
  onStep,
  onStepInto,
  onNextStep,
  onReset,
}: Pick<RunControlsBarProps, 'onStep' | 'onStepInto' | 'onNextStep' | 'onReset'>): IdeElement {
  return (
    <>
      <ActionButton variant="secondary" size="sm" onClick={onStep}>
        Step
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={onStepInto}>
        Step Into
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={onNextStep}>
        Next Step
      </ActionButton>
      <ActionButton variant="ghost" size="sm" onClick={onReset}>
        Reset
      </ActionButton>
    </>
  );
}

export function RunControlsBar(props: RunControlsBarProps): IdeElement {
  return (
    <div
      role="group"
      aria-label="Run controls"
      className="flex flex-wrap items-center gap-1.5 rounded-md border border-border p-2"
    >
      <ActionButton variant="outline" size="sm" onClick={props.onCheck}>
        Check
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={props.onTrialRun}>
        Trial run
      </ActionButton>
      <ActionButton variant="default" size="sm" onClick={props.onDebugRun}>
        Run
      </ActionButton>
      <ActionButton
        variant="outline"
        size="sm"
        disabled={props.isPaused}
        onClick={props.onDebugPause}
      >
        Pause
      </ActionButton>
      <StepButtons
        onStep={props.onStep}
        onStepInto={props.onStepInto}
        onNextStep={props.onNextStep}
        onReset={props.onReset}
      />
      {props.isPaused && props.pausedLine !== null ? (
        <StatusBadge tone="caution" compact>
          {`Paused L${props.pausedLine}`}
        </StatusBadge>
      ) : null}
    </div>
  );
}
