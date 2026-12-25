import { ModalSheet } from '@/components/elements/ModalSheet';

export interface ColonyRemoveConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bodyName: string;
  onConfirm: () => void;
}

/** Asks before an active colony is removed: the upfront cost is not refunded. */
export function ColonyRemoveConfirm({
  open,
  onOpenChange,
  bodyName,
  onConfirm,
}: ColonyRemoveConfirmProps) {
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="adaptive"
      title={`Remove the colony on ${bodyName}?`}
      description="It stops paying its profit share and the upfront cost is not refunded. You can build a new one later."
      primaryActionLabel="Remove colony"
      onPrimaryAction={onConfirm}
      secondaryActionLabel="Keep it"
      onSecondaryAction={() => onOpenChange(false)}
    />
  );
}
