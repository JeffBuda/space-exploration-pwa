import { useState } from 'react';
import type { ColonyCriterion, ColonyStatusView } from '@/engine/colony.types';
import { ColonyActiveRow, ColonyOfferCard } from './ColonyCards';
import { ColonyGuideSheet, type ColonyGuideTier } from './ColonyGuideSheet';
import { ColonyCriteriaModal } from './ColonyCriteriaModal';
import { ColonyEstablishPanel } from './ColonyEstablishPanel';
import { ColonyRemoveConfirm } from './ColonyRemoveConfirm';
import { ColonyStatusModal } from './ColonyStatusModal';

export interface OrbitingColonyControls {
  readonly criteria: readonly ColonyCriterion[];
  readonly status: ColonyStatusView;
  /** The first tiers of the build schedule, for the guide. */
  readonly guideTiers: readonly ColonyGuideTier[];
  readonly onEstablish: () => void;
  readonly onFinish: () => void;
  readonly onRemove: () => void;
}

type OpenSheet = 'criteria' | 'status' | 'remove' | 'guide' | null;

interface ColonyCardProps {
  status: ColonyStatusView;
  onEstablish: () => void;
  onShowStatus: () => void;
  onShowGuide: () => void;
}

function ColonyCard({ status, onEstablish, onShowStatus, onShowGuide }: ColonyCardProps) {
  switch (status.kind) {
    case 'none':
      return <ColonyOfferCard onEstablish={onEstablish} onShowGuide={onShowGuide} />;
    case 'establishing':
      return (
        <ColonyEstablishPanel
          build={status}
          onShowStatus={onShowStatus}
          onShowGuide={onShowGuide}
        />
      );
    case 'active':
      return <ColonyActiveRow status={status} onShowStatus={onShowStatus} />;
  }
}

/**
 * The orbit sheet's colony card for the body: the offer, the build under way or the running
 * colony. Establish builds when every criterion is met and otherwise explains the criteria;
 * the card's status entry opens Colony Status, where a build is finished and a colony removed.
 */
export function OrbitingColony({
  bodyName,
  controls,
}: {
  bodyName: string;
  controls: OrbitingColonyControls;
}) {
  const [open, setOpen] = useState<OpenSheet>(null);
  const eligible = controls.criteria.every((rule) => rule.met);
  const onEstablish = () => {
    if (eligible) controls.onEstablish();
    else setOpen('criteria');
  };
  return (
    <>
      <ColonyCard
        status={controls.status}
        onEstablish={onEstablish}
        onShowStatus={() => setOpen('status')}
        onShowGuide={() => setOpen('guide')}
      />
      <ColonyGuideSheet
        open={open === 'guide'}
        onOpenChange={(next) => setOpen(next ? 'guide' : null)}
        tiers={controls.guideTiers}
      />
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
        onConfirm={() => {
          controls.onRemove();
          setOpen(null);
        }}
      />
    </>
  );
}
