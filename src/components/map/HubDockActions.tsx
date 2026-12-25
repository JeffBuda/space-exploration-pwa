import { ArrowLeft, Navigation, PackageCheck, ScanSearch, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { DueDeliveries } from '@/lib/contractView';
import { formatCredits, type CelestialBody } from '@/lib/game';

export interface HubDockActionsProps {
  /** Body picked on the map; its card and Scan / Go to CTA show while it is set. */
  selectedBody?: CelestialBody;
  /** Name of the selected body's parent planet (moons only). */
  selectedBodyParentName?: string;
  /** Scan <body> while unscanned, Go to <body> once scanned: the commit. */
  onGoToBody: (body: CelestialBody) => void;
  onClearSelection: () => void;
  /** Back to Spaceport (docks the ship); offered only where the system has a port. */
  onOpenSpaceport?: () => void;
  /** Present only while a delivery can be handed in at this system. */
  dueDeliveries?: DueDeliveries;
}

/** Scan <body> while the body is unscanned; once scanned there is nothing to scan, so Go to. */
function GoToBodyButton({ body, onGo }: { body: CelestialBody; onGo: (b: CelestialBody) => void }) {
  const Icon = body.scanned ? Navigation : ScanSearch;
  return (
    <ActionButton variant="default" className="w-full" onClick={() => onGo(body)}>
      <Icon className="mr-2 h-4 w-4" /> {body.scanned ? 'Go to' : 'Scan'} {body.name}
    </ActionButton>
  );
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
 * Spaceport, hand in deliveries that are due, and Scan / Go to the picked body. The picked body's
 * CTA is the dock's one primary; the delivery cue exists only while something is due, so the
 * dock takes no height for it otherwise. Probes launch from the Hold tab.
 */
export function HubDockActions(props: HubDockActionsProps) {
  const { selectedBody, onOpenSpaceport, dueDeliveries } = props;
  if (!onOpenSpaceport && !dueDeliveries && !selectedBody) return null;
  return (
    <div data-testid="hub-dock-actions" className="flex flex-col gap-1">
      {onOpenSpaceport || dueDeliveries ? (
        <div className="grid grid-cols-2 gap-1 [&>*:last-child:nth-child(odd)]:col-span-2">
          {onOpenSpaceport ? (
            <ActionButton variant="secondary" onClick={onOpenSpaceport}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              <Store className="mr-2 h-4 w-4" /> Back to Spaceport
            </ActionButton>
          ) : null}
          {dueDeliveries ? <DeliverCue due={dueDeliveries} /> : null}
        </div>
      ) : null}
      {selectedBody ? (
        <>
          <BodyInfoCard
            body={selectedBody}
            parentName={props.selectedBodyParentName}
            onClose={props.onClearSelection}
          />
          <GoToBodyButton body={selectedBody} onGo={props.onGoToBody} />
        </>
      ) : null}
    </div>
  );
}
