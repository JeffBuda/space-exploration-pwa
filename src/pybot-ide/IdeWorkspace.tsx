import { use, useReducer } from 'react';
import { problemsOf, type IdeProblem } from './check/problems';
import { CodeEditor } from './editor/CodeEditor';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';
import { scriptViewSnapshot } from './sim/session';
import { ideCommands, type IdeCommands } from './state/ideCommands';
import { activeScript, createIdeState, ideReducer, type IdeState } from './state/ideState';
import { ConsolePanel } from './ui/ConsolePanel';
import { IdeDialogs } from './ui/IdeDialogs';
import { IdeHeader } from './ui/IdeHeader';
import { LibraryActions } from './ui/LibraryActions';
import { MemoryPanel } from './ui/MemoryPanel';
import { NoticeBar } from './ui/NoticeBar';
import { ProblemsPanel } from './ui/ProblemsPanel';
import { ReferencePanel } from './ui/ReferencePanel';
import { RunControlsBar } from './ui/RunControlsBar';
import { ScriptList } from './ui/ScriptList';
import { SessionBar } from './ui/SessionBar';
import { StateViewerPanel } from './ui/StateViewerPanel';
import type { IdeElement } from './ui/element';

export interface IdeWorkspaceProps {
  readonly opening: Promise<OpenedLibrary>;
  readonly shell: ScriptShell;
}

function WorkspaceToolbar({
  state,
  commands,
}: {
  readonly state: IdeState;
  readonly commands: IdeCommands;
}): IdeElement {
  const referenceOpen = state.bottomTab === 'reference';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <ScriptList scripts={state.scripts} activeId={state.activeId} onSelect={commands.select} />
        <LibraryActions
          onNew={commands.newScript}
          onRename={commands.openRename}
          onImport={commands.openImport}
          onExport={commands.exportScript}
        />
      </div>
      <SessionBar
        seedDraft={state.seedDraft}
        onSeedDraftChange={commands.draftSeed}
        onApplySeed={commands.applyNewSeed}
        onOpenForkSave={commands.openForkSave}
        showWhitespace={state.showWhitespace}
        onToggleWhitespace={commands.toggleWhitespace}
        referenceOpen={referenceOpen}
        onToggleReference={() => {
          commands.selectBottomTab(referenceOpen ? 'problems' : 'reference');
        }}
      />
    </div>
  );
}

function MainRow({
  state,
  commands,
  source,
}: {
  readonly state: IdeState;
  readonly commands: IdeCommands;
  readonly source: string;
}): IdeElement {
  const scriptView = scriptViewSnapshot(state.gameState, state.pybot);
  return (
    <div className="flex flex-1 flex-col gap-3 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col">
        <CodeEditor
          key={`${state.revision}-${String(state.showWhitespace)}`}
          initialSource={source}
          onEdit={commands.edit}
          showWhitespace={state.showWhitespace}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2 lg:w-[46%]">
        <StateViewerPanel scriptView={scriptView} gameState={state.gameState} />
        <RunControlsBar
          onCheck={commands.checkNow}
          onTrialRun={commands.trialRun}
          onStep={commands.stepRun}
          onReset={commands.resetSession}
        />
      </div>
    </div>
  );
}

function BottomPanels({
  state,
  commands,
  problems,
}: {
  readonly state: IdeState;
  readonly commands: IdeCommands;
  readonly problems: readonly IdeProblem[];
}): IdeElement {
  const trialMemory =
    state.lastTrial !== null && state.lastTrial.status !== 'check-error'
      ? state.lastTrial.memoryAfter
      : null;
  return (
    <div className="grid grid-cols-1 gap-2 rounded-md border border-border lg:grid-cols-3">
      <section
        className="min-w-0 border-b border-border lg:border-r lg:border-b-0"
        aria-label="Check"
      >
        <ProblemsPanel problems={problems} />
      </section>
      <div className="min-w-0 border-b border-border lg:border-r lg:border-b-0">
        <ConsolePanel
          summary={state.lastRunSummary}
          consoleLines={state.consoleLines}
          counters={state.pybot.counters}
          pybotMode={state.pybot.mode}
          lastCommands={state.lastCommands}
          onCopyDump={commands.copyFaultDump}
        />
      </div>
      <div className="min-w-0">
        <MemoryPanel
          memory={trialMemory ?? state.pybot.memory}
          isTrialPreview={trialMemory !== null}
        />
      </div>
    </div>
  );
}

/** The one state root. It suspends until the library has opened, then renders the scripts it holds. */
export function IdeWorkspace({ opening, shell }: IdeWorkspaceProps): IdeElement {
  const library = use(opening);
  const [state, dispatch] = useReducer(ideReducer, library, createIdeState);
  const commands = ideCommands(state, dispatch, library, shell);
  const active = activeScript(state);
  const problems = active?.problems ?? problemsOf('');
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <IdeHeader problemCount={problems.length} persistent={state.persistent} />
      <WorkspaceToolbar state={state} commands={commands} />
      <NoticeBar notices={state.notices} onDismiss={commands.dismissNotices} />
      <main className="flex flex-1 flex-col gap-3 p-3">
        <MainRow state={state} commands={commands} source={active?.record.source ?? ''} />
        <BottomPanels state={state} commands={commands} problems={problems} />
        {state.bottomTab === 'reference' ? (
          <div className="rounded-md border border-border">
            <ReferencePanel />
          </div>
        ) : null}
      </main>
      <IdeDialogs dialog={state.dialog} commands={commands} />
    </div>
  );
}
