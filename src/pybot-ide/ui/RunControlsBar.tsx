import { ActionButton } from '@/components/elements/ActionButton';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';

interface RunControlsBarProps {
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly onCheck: () => void;
  readonly onTrialRun: () => void;
  readonly onStep: () => void;
}

/** The editor pane's actions: keep the script, validate it, preview a run, or run one step for real. */
export function RunControlsBar({
  canSave,
  onSave,
  onCheck,
  onTrialRun,
  onStep,
}: RunControlsBarProps): IdeElement {
  return (
    <div role="group" aria-label="Run controls" className="flex flex-wrap items-center gap-1.5">
      <ActionButton
        variant="outline"
        size="sm"
        className={COMPACT_BUTTON}
        disabled={!canSave}
        title="Save (Ctrl/Cmd+S)"
        onClick={onSave}
      >
        Save
      </ActionButton>
      <ActionButton variant="outline" size="sm" className={COMPACT_BUTTON} onClick={onCheck}>
        Check
      </ActionButton>
      <ActionButton variant="default" size="sm" className={COMPACT_BUTTON} onClick={onTrialRun}>
        Trial run
      </ActionButton>
      <ActionButton variant="secondary" size="sm" className={COMPACT_BUTTON} onClick={onStep}>
        Step
      </ActionButton>
    </div>
  );
}
