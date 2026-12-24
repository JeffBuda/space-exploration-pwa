import { ModalSheet } from '@/components/elements/ModalSheet';
import type { ColonyStatusView } from '@/engine/colony.types';

export interface ColonyRemoveConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bodyName: string;
  status: ColonyStatusView;
  onConfirm: () => void;
}

/** Asks before a colony is removed or a build cancelled: nothing is refunded either way. */
export function ColonyRemoveConfirm({
  open,
  onOpenChange,
  bodyName,
  status,
  onConfirm,
}: ColonyRemoveConfirmProps) {
  const building = status.kind === 'establishing';
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="adaptive"
      title={building ? `Cancel the colony on ${bodyName}?` : `Remove the colony on ${bodyName}?`}
      description={
        building
          ? 'The upfront cost and the profit share earned so far are lost. You can start again later.'
          : 'It stops paying its profit share and the upfront cost is not refunded. You can build a new one later.'
      }
      primaryActionLabel={building ? 'Cancel build' : 'Remove colony'}
      onPrimaryAction={onConfirm}
      secondaryActionLabel="Keep it"
      onSecondaryAction={() => onOpenChange(false)}
    />
  );
}
