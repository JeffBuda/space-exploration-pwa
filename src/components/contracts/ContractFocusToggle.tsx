import { Route } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface ContractFocusToggleProps {
  destinationName: string;
  focused: boolean;
  onToggle: () => void;
}

/** Card border while its route is shown on the map. */
export const FOCUSED_CARD_CLASS = 'border-accent ring-1 ring-accent/60';

/** Shows (or hides) the shortest path from the ship to this contract's destination on the map. */
export function ContractFocusToggle({
  destinationName,
  focused,
  onToggle,
}: ContractFocusToggleProps) {
  return (
    <ActionButton
      variant={focused ? 'secondary' : 'outline'}
      size="sm"
      aria-pressed={focused}
      aria-label={`${focused ? 'Hide' : 'Show'} route to ${destinationName} on the map`}
      className={cn('shrink-0 gap-1', focused && 'ring-1 ring-accent/70')}
      onClick={onToggle}
    >
      <Route aria-hidden className="size-4" />
      Route
    </ActionButton>
  );
}
