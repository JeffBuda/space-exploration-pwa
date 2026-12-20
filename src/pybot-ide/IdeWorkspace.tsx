import { use, useReducer } from 'react';
import { problemsOf } from './check/problems';
import { CodeEditor } from './editor/CodeEditor';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';
import { ideCommands } from './state/ideCommands';
import { activeScript, createIdeState, ideReducer } from './state/ideState';
import { IdeDialogs } from './ui/IdeDialogs';
import { IdeHeader } from './ui/IdeHeader';
import { LibraryActions } from './ui/LibraryActions';
import { NoticeBar } from './ui/NoticeBar';
import type { IdeElement } from './ui/element';
import { ProblemsPanel } from './ui/ProblemsPanel';
import { ScriptList } from './ui/ScriptList';

export interface IdeWorkspaceProps {
  readonly opening: Promise<OpenedLibrary>;
  readonly shell: ScriptShell;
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
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
        <ScriptList scripts={state.scripts} activeId={state.activeId} onSelect={commands.select} />
        <LibraryActions
          onNew={commands.newScript}
          onRename={commands.openRename}
          onImport={commands.openImport}
          onExport={commands.exportScript}
        />
      </div>
      <NoticeBar notices={state.notices} onDismiss={commands.dismissNotices} />
      <main className="flex flex-1 flex-col gap-2 p-3 md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <CodeEditor
            key={state.revision}
            initialSource={active?.record.source ?? ''}
            onEdit={commands.edit}
          />
        </div>
        <section className="md:w-80" aria-label="Check">
          <ProblemsPanel problems={problems} />
        </section>
      </main>
      <IdeDialogs dialog={state.dialog} commands={commands} />
    </div>
  );
}
