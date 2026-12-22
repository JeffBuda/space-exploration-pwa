import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { PyBotMode } from '@/engine/gameStateMachine.types';
import { isPyBotScriptModified, type PyBotLibraryScript } from '@/lib/pybotLibrary';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotControlsProps {
  readonly mode: PyBotMode;
  readonly canActivate: boolean;
  readonly onActivate: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onDeactivate: () => void;
  readonly onTest: () => void;
  readonly onResetMemory: () => void;
}

/** Primary runtime controls for AutoPylot: Activate, Pause/Resume, Deactivate, Trial, Reset memory. */
export function PyBotControls({ mode, canActivate, ...actions }: PyBotControlsProps) {
  return (
    <SettingsGroup label="Controls" cardClassName="flex flex-wrap items-center gap-2 space-y-0">
      <ActionButton type="button" onClick={actions.onActivate} disabled={!canActivate}>
        Activate
      </ActionButton>
      {mode === 'ACTIVE' ? (
        <ActionButton type="button" variant="secondary" onClick={actions.onPause}>
          Pause
        </ActionButton>
      ) : null}
      {mode === 'PAUSED' || mode === 'FAULT' ? (
        <ActionButton type="button" variant="secondary" onClick={actions.onResume}>
          Resume
        </ActionButton>
      ) : null}
      {mode !== 'IDLE' && mode !== 'ENDED' ? (
        <ActionButton type="button" variant="outline" onClick={actions.onDeactivate}>
          Deactivate
        </ActionButton>
      ) : null}
      <ActionButton type="button" variant="outline" onClick={actions.onTest}>
        Test now
      </ActionButton>
      <ConfirmAction
        label="Reset memory"
        variant="destructive"
        tone="danger"
        title="Reset AutoPylot memory?"
        description="This clears all saved keys in AutoPylot memory for this run."
        confirmLabel="Reset memory"
        onConfirm={actions.onResetMemory}
      />
    </SettingsGroup>
  );
}

/** Selectable script library showing built-in presets (with Modified badges) and custom scripts. */
export function PyBotScriptLibrary(props: {
  readonly scripts: readonly PyBotLibraryScript[];
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
  readonly onDelete: (id: string) => void;
}) {
  return (
    <SettingsGroup label="Library">
      <ul className="space-y-2">
        {props.scripts.map((script) => {
          const isSelected = script.id === props.selectedId;
          const modified = isPyBotScriptModified(script);
          return (
            <li key={script.id} className="flex items-center gap-2">
              <ActionButton
                type="button"
                variant={isSelected ? 'secondary' : 'outline'}
                className="flex-1 justify-between lg:max-w-none"
                onClick={() => props.onSelect(script.id)}
                aria-pressed={isSelected}
              >
                <span className="truncate">{script.name}</span>
                {modified ? (
                  <StatusBadge tone="caution" compact>
                    Modified
                  </StatusBadge>
                ) : null}
              </ActionButton>
              {script.builtIn ? null : (
                <ActionButton
                  type="button"
                  variant="ghost"
                  aria-label={`Delete ${script.name}`}
                  onClick={() => props.onDelete(script.id)}
                >
                  Delete
                </ActionButton>
              )}
            </li>
          );
        })}
      </ul>
    </SettingsGroup>
  );
}
