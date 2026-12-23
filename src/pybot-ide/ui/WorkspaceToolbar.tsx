import { activeScript } from '../state/ideState';
import type { IdeElement } from './element';
import { LibraryActions } from './LibraryActions';
import type { PanelProps } from './panelProps';
import { SessionBar } from './SessionBar';

export function WorkspaceToolbar({ state, commands }: PanelProps): IdeElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border bg-muted/20 px-3 py-1.5">
      <SessionBar
        seed={state.seed}
        origin={state.origin}
        seedDraft={state.seedDraft}
        onSeedDraftChange={commands.draftSeed}
        onApplySeed={commands.applyNewSeed}
        onOpenLoadSave={commands.openForkSave}
        onResetGame={commands.resetSession}
        showWhitespace={state.showWhitespace}
        onToggleWhitespace={commands.toggleWhitespace}
        referenceOpen={state.referenceOpen}
        onToggleReference={commands.toggleReference}
      />
      <LibraryActions
        canAct={activeScript(state) !== undefined}
        onRename={commands.openRename}
        onImport={commands.openImport}
        onExport={commands.exportScript}
      />
    </div>
  );
}
