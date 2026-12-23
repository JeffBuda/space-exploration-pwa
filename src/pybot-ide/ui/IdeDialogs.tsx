import type { IdeCommands } from '../state/ideCommands';
import type { IdeDialog, LibraryScript } from '../state/ideState';
import { CloseTabDialog } from './CloseTabDialog';
import type { IdeElement } from './element';
import { ForkSaveDialog } from './ForkSaveDialog';
import { ImportDialog } from './ImportDialog';
import { RenameDialog } from './RenameDialog';

interface IdeDialogsProps {
  readonly dialog: IdeDialog | null;
  readonly scripts: readonly LibraryScript[];
  readonly commands: IdeCommands;
}

type LibraryDialog = Exclude<IdeDialog, { readonly kind: 'closeTab' }>;

function LibraryDialogs({
  dialog,
  commands,
}: {
  readonly dialog: LibraryDialog;
  readonly commands: IdeCommands;
}): IdeElement {
  if (dialog.kind === 'rename') {
    return (
      <RenameDialog
        draft={dialog.draft}
        onDraftChange={commands.draftName}
        onConfirm={commands.confirmRename}
        onClose={commands.closeDialog}
      />
    );
  }
  if (dialog.kind === 'forkSave') {
    return (
      <ForkSaveDialog
        problem={dialog.problem}
        onFile={commands.forkSaveFile}
        onPaste={commands.forkSavePaste}
        onLoadLocal={commands.forkLocalSave}
        onClose={commands.closeDialog}
      />
    );
  }
  return (
    <ImportDialog
      problem={dialog.problem}
      onFile={commands.importFile}
      onPaste={commands.importPaste}
      onClose={commands.closeDialog}
    />
  );
}

export function IdeDialogs({ dialog, scripts, commands }: IdeDialogsProps): IdeElement | null {
  if (dialog === null) return null;
  if (dialog.kind !== 'closeTab') return <LibraryDialogs dialog={dialog} commands={commands} />;
  const closing = scripts.find((entry) => entry.record.id === dialog.id);
  return (
    <CloseTabDialog
      name={closing?.record.name ?? 'this script'}
      onSave={commands.confirmCloseSave}
      onDiscard={commands.confirmCloseDiscard}
      onCancel={commands.closeDialog}
    />
  );
}
