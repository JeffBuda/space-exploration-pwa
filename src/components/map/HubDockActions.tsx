import { ArrowLeft, PackageCheck, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { DueDeliveries } from '@/lib/contractView';
import { formatCredits } from '@/lib/game';

export interface HubDockActionsProps {
  /** Back to Spaceport (docks the ship); offered only where the system has a port. */
  onOpenSpaceport?: () => void;
  /** Present only while a delivery can be handed in at this system. */
  dueDeliveries?: DueDeliveries;
}

/** "Deliver 2 · +340 CR": hands in every delivery that is due here in one tap. */
function DeliverCue({ due }: { due: DueDeliveries }) {
  return (
    <ActionButton variant="secondary" onClick={due.onDeliver}>
      <PackageCheck className="mr-2 h-4 w-4" />
      {`Deliver ${String(due.count)} · +${formatCredits(due.payoutCredits)} CR`}
    </ActionButton>
  );
}

/**
 * HubDockActions — what the ship can do at its own system once the map shows orbits: back to the
 * Spaceport and hand in deliveries that are due. The delivery cue exists only while something is
 * due, so the dock takes no height for it otherwise. A tapped body's Scan / Go to lives in the
 * selection sheet; probes launch from the Hold tab.
 */
export function HubDockActions({ onOpenSpaceport, dueDeliveries }: HubDockActionsProps) {
  if (!onOpenSpaceport && !dueDeliveries) return null;
  return (
    <div data-testid="hub-dock-actions" className="flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-1 [&>*:last-child:nth-child(odd)]:col-span-2">
        {onOpenSpaceport ? (
          <ActionButton variant="secondary" onClick={onOpenSpaceport}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            <Store className="mr-2 h-4 w-4" /> Back to Spaceport
          </ActionButton>
        ) : null}
        {dueDeliveries ? <DeliverCue due={dueDeliveries} /> : null}
      </div>
    </div>
  );
}
