import { ActionButton } from '@/components/elements/ActionButton';
import type { IdeElement } from './element';

interface LibraryActionsProps {
  readonly onNew: () => void;
  readonly onRename: () => void;
  readonly onImport: () => void;
  readonly onExport: () => void;
}

export function LibraryActions({
  onNew,
  onRename,
  onImport,
  onExport,
}: LibraryActionsProps): IdeElement {
  return (
    <div role="group" aria-label="Library" className="flex flex-wrap gap-2">
      <ActionButton variant="outline" size="sm" onClick={onNew}>
        New script
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={onRename}>
        Rename
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={onImport}>
        Import
      </ActionButton>
      <ActionButton variant="outline" size="sm" onClick={onExport}>
        Export
      </ActionButton>
    </div>
  );
}
