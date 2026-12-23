import { useState, useSyncExternalStore } from 'react';
import type { GameState, PyBotJsonObject } from '@/engine/gameStateMachine.types';
import {
  clearPyBotConsole,
  getPyBotConsoleSnapshot,
  subscribePyBotConsole,
} from '@/lib/pybotConsole';
import {
  AUTOBOT_SURVEY_CHARTER_ID,
  clonePyBotScript,
  createBlankPyBotScript,
  deletePyBotScript,
  getPyBotLibrarySnapshot,
  isPyBotScriptModified,
  resetBuiltInPyBotScript,
  savePyBotScript,
  subscribePyBotLibrary,
  type PyBotLibraryScript,
} from '@/lib/pybotLibrary';
import { checkPyBotScript, runPyBotTrial, type PyBotTrialOutcome } from '@/lib/pybotRuntime';
import { PyBotCharterPanel } from './PyBotCharterPanel';
import { PyBotConsolePanel } from './PyBotConsolePanel';
import { PyBotEditorErrorBoundary } from './PyBotEditorErrorBoundary';
import { PyBotImportPanel } from './PyBotImportPanel';
import { PyBotControls, PyBotScriptLibrary } from './PyBotLibrarySection';
import { PyBotSourcePanel } from './PyBotSourcePanel';
import { PyBotStatusPanel } from './PyBotStatusPanel';

export interface PyBotTabProps {
  readonly state: GameState;
  readonly onActivate: (script: {
    readonly id: string;
    readonly name: string;
    readonly source: string;
    readonly languageVersion: number;
    readonly initialMemory?: PyBotJsonObject;
  }) => void;
  readonly onPatchMemory?: (patch: PyBotJsonObject) => void;
  readonly onDeactivate: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onResetMemory: () => void;
}

interface DraftEdit {
  readonly id: string;
  readonly source: string;
}

function pickScript(scripts: readonly PyBotLibraryScript[], id: string): PyBotLibraryScript {
  return scripts.find((script) => script.id === id) ?? scripts[0];
}

function sourceOf(script: PyBotLibraryScript, draft: DraftEdit | null): string {
  return draft?.id === script.id ? draft.source : script.source;
}

/**
 * AutoPylot drawer tab: runtime status, Charter & Standing Orders controls, editable built-in
 * presets with Reset to Default, custom script library, import, Trial runner, and console.
 * Zero `useEffect`.
 */
export function PyBotTab(props: PyBotTabProps) {
  const { state, onActivate, onPatchMemory, onDeactivate, onPause, onResume, onResetMemory } =
    props;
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
  const [selectedId, setSelectedId] = useState(state.pybot.scriptId || AUTOBOT_SURVEY_CHARTER_ID);
  const [draft, setDraft] = useState<DraftEdit | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [trial, setTrial] = useState<PyBotTrialOutcome | null>(null);

  const selectedScript = pickScript(scripts, selectedId);
  const activeSource = sourceOf(selectedScript, draft);
  const hasUnsavedChanges = activeSource !== selectedScript.source;
  const activeTarget = selectedScript.id === 'starter-recon-probe' ? 'probe' : 'ship';
  const checkOutcome = checkPyBotScript(activeSource, undefined, activeTarget);
  const diagnostics = checkOutcome.ok ? [] : checkOutcome.diagnostics;

  const charterScript = pickScript(scripts, AUTOBOT_SURVEY_CHARTER_ID);
  const charterSource = sourceOf(charterScript, draft);
  const charterCheck = checkPyBotScript(charterSource, undefined, 'ship');

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setDraft(null);
    setSaveError(null);
    setTrial(null);
  };

  const handleSave = () => {
    const result = savePyBotScript({
      id: selectedScript.id,
      name: selectedScript.name,
      source: activeSource,
      languageVersion: selectedScript.languageVersion,
    });
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    setSaveError(null);
    setDraft(null);
  };

  const handleActivate = () => {
    if (!checkOutcome.ok) return;
    if (hasUnsavedChanges) handleSave();
    onActivate({
      id: selectedScript.id,
      name: selectedScript.name,
      source: activeSource,
      languageVersion: selectedScript.languageVersion,
    });
  };

  const handleLaunchCharter = (initialMemory: PyBotJsonObject) => {
    if (!charterCheck.ok) return;
    if (charterSource !== charterScript.source) {
      savePyBotScript({
        id: charterScript.id,
        name: charterScript.name,
        source: charterSource,
        languageVersion: charterScript.languageVersion,
      });
      setDraft(null);
    }
    setSelectedId(charterScript.id);
    onActivate({
      id: charterScript.id,
      name: charterScript.name,
      source: charterSource,
      languageVersion: charterScript.languageVersion,
      initialMemory,
    });
  };

  const handleResetDefault = () => {
    const restored = resetBuiltInPyBotScript(selectedScript.id);
    setDraft(null);
    setSaveError(null);
    setTrial(null);
    onResetMemory();
    if (restored?.id === state.pybot.scriptId && state.pybot.mode !== 'IDLE') {
      onDeactivate();
    }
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
      {onPatchMemory ? (
        <PyBotCharterPanel
          state={state}
          canLaunch={charterCheck.ok}
          onLaunchCharter={handleLaunchCharter}
          onPatchMemory={onPatchMemory}
        />
      ) : null}
      <PyBotScriptLibrary
        scripts={scripts}
        selectedId={selectedScript.id}
        onSelect={handleSelect}
        onDelete={(id) => {
          deletePyBotScript(id);
          if (selectedId === id) handleSelect(AUTOBOT_SURVEY_CHARTER_ID);
        }}
      />
      <PyBotEditorErrorBoundary label="Python Code Editor" resetKey={selectedScript.id}>
        <PyBotSourcePanel
          scriptName={selectedScript.name}
          source={activeSource}
          isBuiltIn={selectedScript.builtIn === true}
          isModified={isPyBotScriptModified(selectedScript) || hasUnsavedChanges}
          hasUnsavedChanges={hasUnsavedChanges}
          saveError={saveError}
          diagnostics={diagnostics}
          trial={trial}
          onChangeSource={(next) => {
            setDraft({ id: selectedScript.id, source: next });
            setSaveError(null);
          }}
          onSave={handleSave}
          onClone={() => {
            const cloned = clonePyBotScript(selectedScript.id);
            if (cloned.ok) handleSelect(cloned.script.id);
          }}
          onCreateNew={() => {
            const created = createBlankPyBotScript();
            if (created.ok) handleSelect(created.script.id);
          }}
          onResetDefault={handleResetDefault}
        />
        <PyBotImportPanel onImported={handleSelect} />
      </PyBotEditorErrorBoundary>
      <PyBotConsolePanel entries={consoleEntries} onClear={clearPyBotConsole} />
    </div>
  );
}
