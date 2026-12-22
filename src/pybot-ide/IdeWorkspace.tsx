import { use, useReducer } from 'react';
import { problemsOf, type IdeProblem } from './check/problems';
import { CodeEditor } from './editor/CodeEditor';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';
import { activeDebugFrame, activeDebugLine } from './sim/debugSession';
import { scriptViewSnapshot } from './sim/session';
import { ideCommands, type IdeCommands } from './state/ideCommands';
import { activeScript, createIdeState, ideReducer, type IdeState } from './state/ideState';
import { CallStackPanel } from './ui/CallStackPanel';
import { ChatBotPanel } from './ui/ChatBotPanel';
import { ConsolePanel } from './ui/ConsolePanel';
import { IdeDialogs } from './ui/IdeDialogs';
import { IdeHeader } from './ui/IdeHeader';
import { IdeLogPanel } from './ui/IdeLogPanel';
import { LibraryActions } from './ui/LibraryActions';
import { LocalsPanel } from './ui/LocalsPanel';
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

function EditorColumn({
  state,
  commands,
  source,
}: {
  readonly state: IdeState;
  readonly commands: IdeCommands;
  readonly source: string;
}): IdeElement {
  const debugLine = activeDebugLine(state.debugSession);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <CodeEditor
        key={`${state.revision}-${String(state.showWhitespace)}-${String(debugLine ?? '')}`}
        initialSource={source}
        onEdit={commands.edit}
        showWhitespace={state.showWhitespace}
        activeLine={debugLine}
      />
      <RunControlsBar
        isPaused={state.debugSession?.status === 'paused'}
        pausedLine={debugLine}
        onCheck={commands.checkNow}
        onTrialRun={commands.trialRun}
        onDebugRun={commands.debugRun}
        onDebugPause={commands.debugPause}
        onStep={commands.stepRun}
        onStepInto={commands.debugStepInto}
        onNextStep={commands.debugNextStep}
        onReset={commands.resetSession}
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
      <EditorColumn state={state} commands={commands} source={source} />
      <div className="flex min-w-0 flex-col gap-2 lg:w-[46%]">
        <StateViewerPanel scriptView={scriptView} gameState={state.gameState} />
        <ChatBotPanel
          chat={state.chat}
          draft={state.chatDraft}
          gamePhase={state.gameState.gamePhase}
          onDraftChange={commands.draftChat}
          onSend={commands.sendChat}
          onConfirm={commands.confirmChat}
          onCancel={commands.cancelChat}
        />
      </div>
    </div>
  );
}

function memoryViewOf(state: IdeState) {
  const { debugSession: debug, lastTrial: trial } = state;
  if (debug !== null && debug.status !== 'check-error') {
    return {
      memory: debug.memoryAfter,
      isTrialPreview: false,
      isDebugPaused: debug.status === 'paused',
    };
  }
  if (trial !== null && trial.status !== 'check-error') {
    return { memory: trial.memoryAfter, isTrialPreview: true, isDebugPaused: false };
  }
  return { memory: state.pybot.memory, isTrialPreview: false, isDebugPaused: false };
}

function DebuggerRow({
  state,
  commands,
  scriptName,
}: {
  readonly state: IdeState;
  readonly commands: IdeCommands;
  readonly scriptName: string;
}): IdeElement {
  const debug = state.debugSession;
  const mem = memoryViewOf(state);
  return (
    <div className="grid grid-cols-1 gap-2 rounded-md border border-border lg:grid-cols-3">
      <div className="min-w-0 border-b border-border lg:border-r lg:border-b-0">
        <LocalsPanel frame={activeDebugFrame(debug)} />
      </div>
      <div className="min-w-0 border-b border-border lg:border-r lg:border-b-0">
        <CallStackPanel
          frames={debug?.pause?.frames ?? []}
          selectedIndex={debug?.selectedFrameIndex ?? 0}
          scriptName={scriptName}
          onSelectFrame={commands.selectDebugFrame}
        />
      </div>
      <div className="min-w-0">
        <MemoryPanel
          memory={mem.memory}
          isTrialPreview={mem.isTrialPreview}
          isDebugPaused={mem.isDebugPaused}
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
        <IdeLogPanel
          entries={state.ideLogs}
          filter={state.logFilter}
          onFilterChange={commands.selectLogFilter}
          onClear={commands.clearLogs}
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
        <DebuggerRow
          state={state}
          commands={commands}
          scriptName={active?.record.name ?? 'Script'}
        />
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
