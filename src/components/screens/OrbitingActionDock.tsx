import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { ArrowLeft } from 'lucide-react';
import { OrbitingColonyButton, type OrbitingColonyControls } from './OrbitingColonyButton';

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
  /** The colony action for this body: Establish (with its criteria) or Colony Status. */
  colony: OrbitingColonyControls;
}

/**
 * OrbitingActionDock — the orbit screen's action bar. Back to System always; the scan offer
 * until the body is scanned; the colony action on every body; Land once it is scanned.
 */
export function OrbitingActionDock({
  isScanned,
  bodyName,
  onScanBody,
  onApproachLanding,
  onBackToSystem,
  colony,
}: OrbitingActionDockProps) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to System
        </ActionButton>
      </DockBack>
      {!isScanned && onScanBody ? (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onScanBody}
        >
          Scan {bodyName}
        </ActionButton>
      ) : null}
      <OrbitingColonyButton bodyName={bodyName} controls={colony} />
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
