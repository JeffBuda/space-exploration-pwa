import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface UnsafeRecoveryModalProps {
  /** Whether the modal is visible (gamePhase === 'UNSAFE_RECOVERY'). */
  open: boolean;
  /** Fired when the player accepts the tow to the nearest Spaceport. */
  onAccept: () => void;
}

/**
 * UnsafeRecoveryModal — rendered over LandingScreen when the descent completed
 * on an Unsafe body (gamePhase === 'UNSAFE_RECOVERY').
 * Displays ship destruction and total Cargo Hold loss; the only exit is
 * accepting the tow to the nearest Spaceport (ACCEPT_TOW_RECOVERY).
 */
export function UnsafeRecoveryModal({ open, onAccept }: UnsafeRecoveryModalProps) {
  return (
    <ModalSheet
      open={open}
      title="Ship Destroyed"
      description="The vessel was destroyed on the Unsafe surface — Cargo Hold wiped."
      primaryActionLabel="Accept Tow to Spaceport"
      onPrimaryAction={onAccept}
      explicitDismiss
    >
      <StatusBadge tone="destructive" compact>
        Total Cargo Loss — Hold Wiped
      </StatusBadge>
    </ModalSheet>
  );
}
