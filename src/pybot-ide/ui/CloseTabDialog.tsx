import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { IdeElement } from './element';

interface CloseTabDialogProps {
  readonly name: string;
  readonly onSave: () => void;
  readonly onDiscard: () => void;
  readonly onCancel: () => void;
}

/** Asked before a tab with unsaved changes closes: save them, throw them away, or keep editing. */
export function CloseTabDialog({
  name,
  onSave,
  onDiscard,
  onCancel,
}: CloseTabDialogProps): IdeElement {
  return (
    <ModalSheet
      title={`Save changes to ${name}?`}
      description="Your changes will be lost if you close without saving."
      footerActions={false}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton variant="default" onClick={onSave}>
          Save
        </ActionButton>
        <ActionButton variant="destructive" onClick={onDiscard}>
          Don’t save
        </ActionButton>
        <ActionButton variant="outline" onClick={onCancel}>
          Cancel
        </ActionButton>
      </div>
    </ModalSheet>
  );
}
