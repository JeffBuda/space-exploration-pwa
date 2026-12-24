import { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Navigation,
  ScanSearch,
  Store,
  Wrench,
} from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import type { CelestialBody } from '@/lib/game';
import type { ProbeLaunchView } from '@/lib/probeView';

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
  probeLaunch: ProbeLaunchView;
  deliveries: readonly DeliveryItem[];
  nameOf: SystemNameResolver;
  onCompleteContract: (contractId: string) => void;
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

function TrayToggle({
  open,
  dueCount,
  onToggle,
}: {
  open: boolean;
  dueCount: number;
  onToggle: () => void;
}) {
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <ActionButton variant="secondary" aria-expanded={open} onClick={onToggle}>
      <Wrench className="mr-2 h-4 w-4" /> Probes &amp; deliveries
      {dueCount > 0 ? (
        <StatusBadge tone="success" compact className="ml-1">
          {dueCount}
        </StatusBadge>
      ) : null}
      <Chevron className="ml-1 h-4 w-4" />
    </ActionButton>
  );
}

function ToolsTray({ props }: { props: HubDockActionsProps }) {
  return (
    <div data-testid="hub-tools-tray" className="flex flex-col gap-1">
      <ProbeLaunchPanel {...props.probeLaunch} />
      <ReadyDeliveryList
        items={props.deliveries}
        nameOf={props.nameOf}
        onComplete={props.onCompleteContract}
      />
    </div>
  );
}

/**
 * HubDockActions — what the ship can do at its own system once the map shows orbits: back to the
 * Spaceport, launch probes, hand in deliveries, and Scan / Go to the picked body. The picked body's
 * CTA is the dock's one primary; probes and deliveries tuck into a tray that opens by itself when a
 * delivery is due here.
 */
export function HubDockActions(props: HubDockActionsProps) {
  const { selectedBody, onOpenSpaceport } = props;
  const dueCount = props.deliveries.filter((item) => item.atDestination).length;
  const [open, setOpen] = useState(dueCount > 0);
  return (
    <div data-testid="hub-dock-actions" className="flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-1 [&>*:last-child:nth-child(odd)]:col-span-2">
        {onOpenSpaceport ? (
          <ActionButton variant="secondary" onClick={onOpenSpaceport}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            <Store className="mr-2 h-4 w-4" /> Back to Spaceport
          </ActionButton>
        ) : null}
        <TrayToggle open={open} dueCount={dueCount} onToggle={() => setOpen((o) => !o)} />
      </div>
      {open ? <ToolsTray props={props} /> : null}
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
