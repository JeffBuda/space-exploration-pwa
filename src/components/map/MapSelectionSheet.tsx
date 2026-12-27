import { SelectionSheet } from '@/components/elements/SelectionSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { SelectionDetails } from './SelectionDetails';

export interface MapSelectionSheetProps {
  view: SelectionSheetView;
  placement: 'bottom' | 'card';
  /** Drops the pick. Committing the action runs it first, then this. */
  onClose: () => void;
}

/** The picked star or body as a sheet: pressing its button commits the action and clears the pick. */
export function MapSelectionSheet({ view, placement, onClose }: MapSelectionSheetProps) {
  const { action } = view;
  const commit = action
    ? {
        ...action,
        onPress: () => {
          action.onPress();
          onClose();
        },
      }
    : undefined;
  return (
    <SelectionSheet
      key={view.id}
      title={view.title}
      subtitle={view.subtitle}
      badges={view.badges.map((badge) => (
        <StatusBadge key={badge.label} tone={badge.tone} compact>
          {badge.label}
        </StatusBadge>
      ))}
      action={commit}
      note={view.note}
      onClose={onClose}
      placement={placement}
    >
      <SelectionDetails details={view.details} />
    </SelectionSheet>
  );
}
