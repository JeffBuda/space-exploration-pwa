import { useState, useSyncExternalStore } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import type { GameState, PyBotMode } from '@/engine/gameStateMachine.types';
import {
  clearPyBotConsole,
  getPyBotConsoleSnapshot,
  subscribePyBotConsole,
} from '@/lib/pybotConsole';
import {
  deletePyBotScript,
  getPyBotLibrarySnapshot,
  savePyBotScript,
  subscribePyBotLibrary,
  type PyBotLibraryScript,
} from '@/lib/pybotLibrary';
import { checkPyBotScript, runPyBotTrial, type PyBotTrialOutcome } from '@/lib/pybotRuntime';
import { PyBotConsolePanel } from './PyBotConsolePanel';
import { PyBotEditorShell } from './PyBotEditorShell';
import { PyBotImportPanel } from './PyBotImportPanel';
import { PyBotStatusPanel } from './PyBotStatusPanel';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotTabProps {
  readonly state: GameState;
  readonly onActivate: (script: {
    readonly id: string;
    readonly name: string;
    readonly source: string;
    readonly languageVersion: number;
  }) => void;
  readonly onDeactivate: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onResetMemory: () => void;
}

interface PyBotControlsProps {
  readonly mode: PyBotMode;
  readonly canActivate: boolean;
  readonly onActivate: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onDeactivate: () => void;
  readonly onTest: () => void;
  readonly onResetMemory: () => void;
}

function PyBotControls({ mode, canActivate, ...actions }: PyBotControlsProps) {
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
        title="Reset PyBot memory?"
        description="This clears all saved keys in PyBot memory for this run."
        confirmLabel="Reset memory"
        onConfirm={actions.onResetMemory}
      />
    </SettingsGroup>
  );
}

function ScriptLibraryGroup(props: {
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
          return (
            <li key={script.id} className="flex items-center gap-2">
              <ActionButton
                type="button"
                variant={isSelected ? 'secondary' : 'outline'}
                className="flex-1 justify-start lg:max-w-none"
                onClick={() => props.onSelect(script.id)}
                aria-pressed={isSelected}
              >
                {script.name}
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

function pickSelectedScript(
  scripts: readonly PyBotLibraryScript[],
  selectedId: string
): PyBotLibraryScript {
  return scripts.find((script) => script.id === selectedId) ?? scripts[0];
}

/**
 * PyBot drawer tab: runtime status, script library, paste/file import, inline CodeMirror
 * editor with Check diagnostics, drift diff/Revert/Apply Patch, Full-Screen toggle,
 * Trial runner, and console ring buffer. Zero `useEffect`.
 */
export function PyBotTab(props: PyBotTabProps) {
  const { state, onActivate, onDeactivate, onPause, onResume, onResetMemory } = props;
  const scripts = useSyncExternalStore(
    subscribePyBotLibrary,
    getPyBotLibrarySnapshot,
    getPyBotLibrarySnapshot
  );
  const consoleEntries = useSyncExternalStore(
    subscribePyBotConsole,
    getPyBotConsoleSnapshot,
    getPyBotConsoleSnapshot
  );
  const [selectedId, setSelectedId] = useState(state.pybot.scriptId);
  const [draft, setDraft] = useState<{ readonly id: string; readonly text: string } | null>(null);
  const [trial, setTrial] = useState<PyBotTrialOutcome | null>(null);

  const selectedScript = pickSelectedScript(scripts, selectedId);
  const activeSource =
    draft !== null && draft.id === selectedScript.id ? draft.text : selectedScript.source;
  const checkOutcome = checkPyBotScript(activeSource);
  const isShipScript = state.pybot.scriptId === selectedScript.id;
  const baselineSnapshot =
    isShipScript && state.pybot.lastVerifiedSnapshot !== ''
      ? state.pybot.lastVerifiedSnapshot
      : selectedScript.source;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setDraft(null);
    setTrial(null);
  };

  const handleActivate = () => {
    if (!checkOutcome.ok) return;
    const { id, name, languageVersion } = selectedScript;
    onActivate({ id, name, source: activeSource, languageVersion });
  };

  const handleApplyPatch = (nextSource: string) => {
    const result = savePyBotScript({
      id: selectedScript.builtIn ? undefined : selectedScript.id,
      name: selectedScript.builtIn ? `${selectedScript.name} (Custom)` : selectedScript.name,
      source: nextSource,
      languageVersion: selectedScript.languageVersion,
    });
    if (!result.ok) return;
    setSelectedId(result.script.id);
    setDraft({ id: result.script.id, text: result.script.source });
    if (isShipScript && state.pybot.mode !== 'IDLE' && state.pybot.mode !== 'ENDED') {
      onActivate(result.script);
    }
  };

  const handleDelete = (id: string) => {
    deletePyBotScript(id);
    if (selectedId === id) handleSelect('');
  };

  return (
    <div data-testid="pybot-tab" className="space-y-4 p-2">
      <PyBotStatusPanel state={state} />
      <PyBotControls
        mode={state.pybot.mode}
        canActivate={checkOutcome.ok}
        onActivate={handleActivate}
        onPause={onPause}
        onResume={onResume}
        onDeactivate={onDeactivate}
        onTest={() => setTrial(runPyBotTrial(state, activeSource))}
        onResetMemory={onResetMemory}
      />
      <ScriptLibraryGroup
        scripts={scripts}
        selectedId={selectedScript.id}
        onSelect={handleSelect}
        onDelete={handleDelete}
      />
      <PyBotEditorShell
        editorKey={`ship-${selectedScript.id}`}
        scriptName={selectedScript.name}
        source={activeSource}
        lastVerifiedSnapshot={baselineSnapshot}
        memory={state.pybot.memory}
        fault={isShipScript ? state.pybot.fault : null}
        trial={trial}
        onChange={(text) => setDraft({ id: selectedScript.id, text })}
        onApplyPatch={handleApplyPatch}
      />
      <PyBotImportPanel onImported={handleSelect} />
      <PyBotConsolePanel entries={consoleEntries} onClear={clearPyBotConsole} />
    </div>
  );
}
