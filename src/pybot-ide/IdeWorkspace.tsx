import { use, useReducer } from 'react';
import { problemsOf, type IdeProblem } from './check/problems';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';
import { ideCommands } from './state/ideCommands';
import { activeScript, createIdeState, ideReducer } from './state/ideState';
import { IdeDialogs } from './ui/IdeDialogs';
import { IdeHeader } from './ui/IdeHeader';
import { NoticeBar } from './ui/NoticeBar';
import type { PanelProps } from './ui/panelProps';
import { SplitGroup } from './ui/SplitGroup';
import { bottomPanes, topPanes } from './ui/workbenchPanes';
import { WorkspaceToolbar } from './ui/WorkspaceToolbar';
import type { IdeElement } from './ui/element';

export interface IdeWorkspaceProps {
  readonly opening: Promise<OpenedLibrary>;
  readonly shell: ScriptShell;
}

function Panes({
  state,
  commands,
  problems,
}: PanelProps & { readonly problems: readonly IdeProblem[] }): IdeElement {
  const bottom = bottomPanes({ state, commands }, problems);
  return (
    <SplitGroup
      direction="column"
      label="Workbench"
      panes={[
        {
          id: 'top',
          weight: 6,
          node: (
            <SplitGroup
              direction="row"
              label="Editor and state"
              panes={topPanes({ state, commands })}
            />
          ),
        },
        {
          id: 'bottom',
          weight: 4,
          node: (
            <SplitGroup
              key={bottom.map((pane) => pane.id).join()}
              direction="row"
              label="Results"
              panes={bottom}
            />
          ),
        },
      ]}
    />
  );
}

/** The one state root. It suspends until the library has opened, then renders the scripts it holds. */
export function IdeWorkspace({ opening, shell }: IdeWorkspaceProps): IdeElement {
  const library = use(opening);
  const [state, dispatch] = useReducer(ideReducer, library, createIdeState);
  const commands = ideCommands(state, dispatch, library, shell);
  const problems = activeScript(state)?.problems ?? problemsOf('');
  return (
    <div className="flex h-dvh min-w-[1100px] flex-col overflow-hidden bg-background text-foreground">
      <IdeHeader problemCount={problems.length} persistent={state.persistent} />
      <WorkspaceToolbar state={state} commands={commands} />
      <NoticeBar notices={state.notices} onDismiss={commands.dismissNotices} />
      <main className="flex min-h-0 flex-1 flex-col p-2">
        <Panes state={state} commands={commands} problems={problems} />
      </main>
      <IdeDialogs dialog={state.dialog} scripts={state.scripts} commands={commands} />
    </div>
  );
}
