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
  /** Opens the confirmation to remove the colony or cancel its build. */
  onRemove: () => void;
}

/** The Colony Status sheet: a build's progress with Finish, or an active colony's profit. */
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
      variant="adaptive"
      title={`Colony status: ${bodyName}`}
      description={
        building
          ? 'Building a mining colony. Finish it once it has earned at least 1%.'
          : 'Mining colony on this body.'
      }
      primaryActionLabel={building ? 'Finish Colony' : 'Close'}
      primaryActionDisabled={status.kind === 'establishing' && !status.finishable}
      onPrimaryAction={building ? onFinish : close}
      secondaryActionLabel={building ? 'Close' : undefined}
      onSecondaryAction={close}
    >
      <FactList facts={colonyStatusFacts(status)} ariaLabel="Colony status" className="w-full" />
      <ActionButton variant="destructive" className="min-h-[44px] w-full" onClick={onRemove}>
        {building ? 'Cancel build' : 'Remove colony'}
      </ActionButton>
    </ModalSheet>
  );
}
