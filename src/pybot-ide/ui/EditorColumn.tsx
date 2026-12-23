import { ActionButton } from '@/components/elements/ActionButton';
import { CodeEditor } from '../editor/CodeEditor';
import { activeScript, isDirty, type LibraryScript } from '../state/ideState';
import { COMPACT_BUTTON } from './density';
import type { IdeElement } from './element';
import { IdePane } from './IdePane';
import type { PanelProps } from './panelProps';
import { RunControlsBar } from './RunControlsBar';
import { ScriptTabs } from './ScriptTabs';

function EmptyEditor({ onNew }: { readonly onNew: () => void }): IdeElement {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-muted-foreground">
      <p>No script is open.</p>
      <ActionButton variant="outline" size="sm" className={COMPACT_BUTTON} onClick={onNew}>
        New script from the default AutoPylot script
      </ActionButton>
    </div>
  );
}

function EditorBody({
  state,
  commands,
  active,
}: PanelProps & { readonly active: LibraryScript | undefined }): IdeElement {
  if (active === undefined) return <EmptyEditor onNew={commands.newScript} />;
  return (
    <CodeEditor
      key={`${state.revision}-${String(state.showWhitespace)}`}
      initialSource={active.record.source}
      onEdit={commands.edit}
      onSave={commands.save}
      showWhitespace={state.showWhitespace}
    />
  );
}

function EditorTabs({ state, commands }: PanelProps): IdeElement {
  const tabs = state.openIds.flatMap((id) => state.scripts.filter((s) => s.record.id === id));
  return (
    <div className="shrink-0 bg-muted/30 px-2 pt-1">
      <ScriptTabs
        tabs={tabs}
        closed={state.scripts.filter((s) => !state.openIds.includes(s.record.id))}
        activeId={state.activeId}
        onSelect={commands.select}
        onClose={commands.closeTab}
        onNew={commands.newScript}
      />
    </div>
  );
}

/** The tab strip over the editor pane, whose header carries Save, Check, Trial run and Step. */
export function EditorColumn({ state, commands }: PanelProps): IdeElement {
  const active = activeScript(state);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <EditorTabs state={state} commands={commands} />
      <IdePane
        id="editor"
        actions={
          <RunControlsBar
            canSave={active !== undefined && isDirty(active)}
            onSave={() => {
              if (active !== undefined) commands.save(active.record.source);
            }}
            onCheck={commands.checkNow}
            onTrialRun={commands.trialRun}
            onStep={commands.stepRun}
          />
        }
      >
        <EditorBody state={state} commands={commands} active={active} />
      </IdePane>
    </div>
  );
}
