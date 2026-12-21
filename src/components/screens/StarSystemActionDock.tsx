import { ArrowLeft, Navigation, ScanSearch, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { CelestialBody } from '@/lib/game';

export interface StarSystemActionDockProps {
  /** Whether the current system hosts a Spaceport. */
  hasSpaceport: boolean;
  /** Body picked in the system sheet; shows its info card and makes Scan / Go to it the primary CTA. */
  selectedBody?: CelestialBody;
  /** Name of the selected body's parent planet (moons only). */
  selectedBodyParentName?: string;
  /** Fired when the player taps Scan <body> (Go to <body> once scanned): the commit. */
  onGoToBody?: (body: CelestialBody) => void;
  /** Fired when the player taps Back to Spaceport: the commit that docks the ship. */
  onOpenSpaceport?: () => void;
}

const DOCK_BUTTON_CLASS = 'min-h-[48px] w-full min-w-[44px]';

/** Scan <body> while the body is unscanned; once scanned there is nothing to scan, so Go to. */
function GoToBodyButton({ body, onGo }: { body: CelestialBody; onGo: (b: CelestialBody) => void }) {
  const Icon = body.scanned ? Navigation : ScanSearch;
  return (
    <ActionButton variant="default" className={DOCK_BUTTON_CLASS} onClick={() => onGo(body)}>
      <Icon className="mr-2 h-4 w-4" /> {body.scanned ? 'Go to' : 'Scan'} {body.name}
    </ActionButton>
  );
}

function BackToSpaceportButton({ primary, onClick }: { primary: boolean; onClick: () => void }) {
  return (
    <ActionButton
      variant={primary ? 'default' : 'secondary'}
      className={DOCK_BUTTON_CLASS}
      onClick={onClick}
    >
      <ArrowLeft className="mr-2 h-4 w-4" />
      <Store className="mr-2 h-4 w-4" /> Back to Spaceport
    </ActionButton>
  );
}

/**
 * StarSystemActionDock — the commit buttons of the ship's system sheet. Looking at a body or the
 * Spaceport changes nothing; the game phase advances only on Scan / Go to <body> or Back to
 * Spaceport. Exactly one primary CTA, last (bottom-right): the selected body's, else the
 * Spaceport's. Back to Spaceport (bottom-left) appears only where the system has a port.
 */
export function StarSystemActionDock({
  hasSpaceport,
  selectedBody,
  selectedBodyParentName,
  onGoToBody,
  onOpenSpaceport,
}: StarSystemActionDockProps) {
  const port = hasSpaceport && onOpenSpaceport ? onOpenSpaceport : undefined;
  const go = selectedBody && onGoToBody ? { body: selectedBody, onGo: onGoToBody } : undefined;
  return (
    <ActionDockGrid>
      {selectedBody ? (
        <DockFullWidth>
          <BodyInfoCard body={selectedBody} parentName={selectedBodyParentName} />
        </DockFullWidth>
      ) : null}
      {port ? (
        <DockBack>
          <BackToSpaceportButton primary={!go} onClick={port} />
        </DockBack>
      ) : null}
      {go ? <GoToBodyButton body={go.body} onGo={go.onGo} /> : null}
    </ActionDockGrid>
  );
}
