import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { ArrowLeft } from 'lucide-react';
import { EstablishColonyButton } from './ColonyEstablishPanel';

export interface OrbitingActionDockProps {
  /** Whether the body has been scanned. */
  isScanned: boolean;
  /** The body's name, for the Scan button's label. */
  bodyName: string;
  /** Fired when the player accepts the scan offer; starts the scan minigame. */
  onScanBody?: () => void;
  /** Fired when the player taps Land. */
  onApproachLanding?: () => void;
  /** Fired when the player taps Back to System. */
  onBackToSystem?: () => void;
  /** Whether an establishment is already in progress on this body. */
  establishing: boolean;
  /** Whether a new establishment may begin on this body (scanned, Safe, eligible). */
  canEstablishColony?: boolean;
  /** Fired to begin establishment on this body. */
  onEstablishColony?: () => void;
}

/**
 * OrbitingActionDock — state-change action bar for orbiting body.
 * Renders:
 * - Scan <body> (pre-scan): accepts the offer and starts the scan minigame
 * - Establish Colony (scanned, eligible, not establishing)
 * - Land (post-scan)
 * - Back to System (always)
 */
/** The one body action between Back and Land: scan an unscanned body, or establish a colony on a scanned one. */
function OrbitingScanOrColony({
  isScanned,
  bodyName,
  establishing,
  canEstablishColony,
  onScanBody,
  onEstablishColony,
}: Pick<
  OrbitingActionDockProps,
  | 'isScanned'
  | 'bodyName'
  | 'establishing'
  | 'canEstablishColony'
  | 'onScanBody'
  | 'onEstablishColony'
>) {
  if (establishing) return null;
  if (!isScanned) {
    return onScanBody ? (
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full min-w-[44px]"
        onClick={onScanBody}
      >
        Scan {bodyName}
      </ActionButton>
    ) : null;
  }
  return canEstablishColony && onEstablishColony ? (
    <EstablishColonyButton onEstablish={onEstablishColony} />
  ) : null;
}

export function OrbitingActionDock({
  isScanned,
  bodyName,
  onScanBody,
  onApproachLanding,
  onBackToSystem,
  establishing,
  canEstablishColony,
  onEstablishColony,
}: OrbitingActionDockProps) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to System
        </ActionButton>
      </DockBack>
      <OrbitingScanOrColony
        isScanned={isScanned}
        bodyName={bodyName}
        establishing={establishing}
        canEstablishColony={canEstablishColony}
        onScanBody={onScanBody}
        onEstablishColony={onEstablishColony}
      />
      {isScanned && onApproachLanding ? (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onApproachLanding}
        >
          Land
        </ActionButton>
      ) : null}
    </ActionDockGrid>
  );
}
