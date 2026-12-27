import { Minus, Navigation, Plus, Route, ScanSearch, type LucideIcon } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { SelectionActionIcon, SelectionActionView } from '@/lib/selectionSheetView';

const ICONS: Readonly<Record<SelectionActionIcon, LucideIcon>> = {
  route: Route,
  plus: Plus,
  minus: Minus,
  scan: ScanSearch,
  goto: Navigation,
};

/** The sheet's one primary button; its label says what pressing it commits. */
export function SelectionSheetActionButton({ action }: { action: SelectionActionView }) {
  const Icon = action.icon ? ICONS[action.icon] : null;
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] w-full lg:max-w-none"
      aria-label={action.ariaLabel}
      disabled={action.disabled}
      onClick={action.onPress}
    >
      {Icon ? <Icon aria-hidden className="mr-2 size-4" /> : null}
      {action.label}
    </ActionButton>
  );
}
