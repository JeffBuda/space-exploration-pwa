import { SelectionSheet, type SelectionSheetPlacement } from '@/components/elements/SelectionSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { SelectionDetails } from './SelectionDetails';

export interface MapSelectionSheetProps {
  view: SelectionSheetView;
  placement?: SelectionSheetPlacement;
  /** Closes the sheet. Pressing its button commits and then closes it; omit on a read-only preview. */
  onClose?: () => void;
}

/**
 * The selection sheet of one tapped place on the Star Map, drawn from its view model. Its button
 * runs the commit and then folds the sheet away; a new target (its `key`) opens at the peek.
 */
export function MapSelectionSheet({ view, placement, onClose }: MapSelectionSheetProps) {
  const { action } = view;
  return (
    <SelectionSheet
      key={view.key}
      title={view.title}
      subtitle={view.subtitle}
      badges={view.chips.map((chip) => (
        <StatusBadge key={chip.label} tone={chip.tone} compact>
          {chip.label}
        </StatusBadge>
      ))}
      action={
        action
          ? {
              ...action,
              onPress: () => {
                action.onPress();
                onClose?.();
              },
            }
          : undefined
      }
      note={view.note}
      onClose={onClose}
      placement={placement}
    >
      <SelectionDetails details={view.details} />
    </SelectionSheet>
  );
}
