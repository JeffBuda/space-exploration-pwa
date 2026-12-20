import { ModalSheet } from '@/components/elements/ModalSheet';
import { SearchField } from '@/components/elements/InputControls';
import type { IdeElement } from './element';

interface RenameDialogProps {
  readonly draft: string;
  readonly onDraftChange: (draft: string) => void;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

export function RenameDialog({
  draft,
  onDraftChange,
  onConfirm,
  onClose,
}: RenameDialogProps): IdeElement {
  return (
    <ModalSheet
      title="Rename script"
      primaryActionLabel="Rename"
      onPrimaryAction={onConfirm}
      secondaryActionLabel="Cancel"
      onSecondaryAction={onClose}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <SearchField
        value={draft}
        onChange={onDraftChange}
        clearable={false}
        type="text"
        ariaLabel="Script name"
      />
    </ModalSheet>
  );
}
