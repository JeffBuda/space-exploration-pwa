import { ActionButton } from '@/components/elements/ActionButton';
import type { IdeElement } from './element';

interface RunControlsBarProps {
  readonly onCheck: () => void;
  readonly onTrialRun: () => void;
  readonly onStep: () => void;
  readonly onReset: () => void;
}

export function RunControlsBar({
  onCheck,
  onTrialRun,
  onStep,
  onReset,
}: RunControlsBarProps): IdeElement {
  return (
    <div
      role="group"
      aria-label="Run controls"
      className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2"
    >
      <ActionButton variant="outline" size="sm" onClick={onCheck}>
        Check
      </ActionButton>
      <ActionButton variant="default" size="sm" onClick={onTrialRun}>
        Trial run
      </ActionButton>
      <ActionButton variant="secondary" size="sm" onClick={onStep}>
        Step
      </ActionButton>
      <ActionButton variant="ghost" size="sm" onClick={onReset}>
        Reset
      </ActionButton>
    </div>
  );
}
