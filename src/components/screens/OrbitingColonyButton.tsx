import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ColonyCriterion, ColonyStatusView } from '@/engine/colony.types';
import { ColonyCriteriaModal } from './ColonyCriteriaModal';
import { ColonyRemoveConfirm } from './ColonyRemoveConfirm';
import { ColonyStatusModal } from './ColonyStatusModal';

export interface OrbitingColonyControls {
  /** Establish when no colony or build exists on the body, otherwise Colony Status. */
  readonly action: 'establish' | 'status';
  readonly criteria: readonly ColonyCriterion[];
  readonly status: ColonyStatusView;
  readonly onEstablish: () => void;
  readonly onFinish: () => void;
  readonly onRemove: () => void;
}

type OpenSheet = 'criteria' | 'status' | 'remove' | null;

/**
 * The orbit dock's colony action. Establish begins the build when every criterion is met;
 * otherwise it explains the criteria. Colony Status opens the body's colony sheet.
 */
export function OrbitingColonyButton({
  bodyName,
  controls,
}: {
  bodyName: string;
  controls: OrbitingColonyControls;
}) {
  const [open, setOpen] = useState<OpenSheet>(null);
  const isStatus = controls.action === 'status';
  const eligible = controls.criteria.every((rule) => rule.met);
  const onPress = () => {
    if (isStatus) setOpen('status');
    else if (eligible) controls.onEstablish();
    else setOpen('criteria');
  };
  return (
    <>
      <ActionButton
        variant="secondary"
        className="min-h-[48px] w-full min-w-[44px]"
        onClick={onPress}
      >
        {isStatus ? 'Colony Status' : 'Establish Colony'}
      </ActionButton>
      <ColonyCriteriaModal
        open={open === 'criteria'}
        onOpenChange={(next) => setOpen(next ? 'criteria' : null)}
        bodyName={bodyName}
        criteria={controls.criteria}
      />
      <ColonyStatusModal
        open={open === 'status'}
        onOpenChange={(next) => setOpen(next ? 'status' : null)}
        bodyName={bodyName}
        status={controls.status}
        onFinish={controls.onFinish}
        onRemove={() => setOpen('remove')}
      />
      <ColonyRemoveConfirm
        open={open === 'remove'}
        onOpenChange={(next) => setOpen(next ? 'remove' : 'status')}
        bodyName={bodyName}
        status={controls.status}
        onConfirm={() => {
          controls.onRemove();
          setOpen(null);
        }}
      />
    </>
  );
}
