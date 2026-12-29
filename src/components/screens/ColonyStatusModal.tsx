import { ActionButton } from '@/components/elements/ActionButton';
import { FactList } from '@/components/elements/FactList';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { ColonyStatusView } from '@/engine/colony.types';
import { colonyStatusFacts } from './colonyStatusFacts';

export interface ColonyStatusModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bodyName: string;
  status: ColonyStatusView;
  onFinish: () => void;
  /** Opens the confirmation to remove an active colony. */
  onRemove: () => void;
}

/**
 * The Colony Status sheet: a build's progress with Finish, or an active colony's profit with
 * Remove. A build under way cannot be cancelled from here.
 */
export function ColonyStatusModal({
  open,
  onOpenChange,
  bodyName,
  status,
  onFinish,
  onRemove,
}: ColonyStatusModalProps) {
  const close = () => onOpenChange(false);
  const building = status.kind === 'establishing';
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="centered"
      title={`Colony status: ${bodyName}`}
      description={
        building
          ? 'Building a mining colony. Leaving orbit, or finishing here at 1% or more, locks in the whole percent earned.'
          : 'Mining colony on this body.'
      }
      primaryActionLabel={building ? 'Finish Colony' : 'Close'}
      primaryActionDisabled={status.kind === 'establishing' && !status.finishable}
      onPrimaryAction={building ? onFinish : close}
      secondaryActionLabel={building ? 'Close' : undefined}
      onSecondaryAction={close}
    >
      <FactList facts={colonyStatusFacts(status)} ariaLabel="Colony status" className="w-full" />
      {building ? null : (
        <p className="text-label text-muted-foreground">
          Every colony’s payouts add up under Comms, Financials.
        </p>
      )}
      {building ? null : (
        <ActionButton variant="destructive" className="min-h-[44px] w-full" onClick={onRemove}>
          Remove colony
        </ActionButton>
      )}
    </ModalSheet>
  );
}
