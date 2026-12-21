import type { IdeCommands } from '../state/ideCommands';
import type { IdeDialog } from '../state/ideState';
import type { IdeElement } from './element';
import { ForkSaveDialog } from './ForkSaveDialog';
import { ImportDialog } from './ImportDialog';
import { RenameDialog } from './RenameDialog';

interface IdeDialogsProps {
  readonly dialog: IdeDialog | null;
  readonly commands: IdeCommands;
}

export function IdeDialogs({ dialog, commands }: IdeDialogsProps): IdeElement | null {
  if (dialog === null) {
    return null;
  }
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
