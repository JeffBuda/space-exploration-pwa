import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { ArrowLeft } from 'lucide-react';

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
  /**
   * Set while a colony build is under way: Tap to accelerate becomes the dock's one primary
   * button and Scan / Land step down to secondary.
   */
  onAccelerateColonyBuild?: (comboTier: number) => void;
  /** The build has reached its top tier, so there is nothing left to accelerate. */
  colonyBuildComplete?: boolean;
}

/**
 * OrbitingActionDock — the orbit sheet's action bar. Back to System always; the scan offer until
 * the body is scanned, then Land. Exactly one button is primary: Tap to accelerate while a colony
 * build is under way, otherwise Scan or Land. Colony controls live in the sheet body, not here.
 */
export function OrbitingActionDock({
  isScanned,
  bodyName,
  onScanBody,
  onApproachLanding,
  onBackToSystem,
  onAccelerateColonyBuild,
  colonyBuildComplete = false,
}: OrbitingActionDockProps) {
  const advance = onAccelerateColonyBuild ? 'secondary' : 'default';
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to System
        </ActionButton>
      </DockBack>
      {!isScanned && onScanBody ? (
        <ActionButton variant={advance} className="w-full min-w-[44px]" onClick={onScanBody}>
          Scan {bodyName}
        </ActionButton>
      ) : null}
      {isScanned && onApproachLanding ? (
        <ActionButton variant={advance} className="w-full min-w-[44px]" onClick={onApproachLanding}>
          Land
        </ActionButton>
      ) : null}
      {onAccelerateColonyBuild ? (
        <DockFullWidth>
          <SpeedUpButton
            label="Tap to accelerate"
            onTap={(_skip, tier) => onAccelerateColonyBuild(tier)}
            disabled={colonyBuildComplete}
          />
        </DockFullWidth>
      ) : null}
    </ActionDockGrid>
  );
}
