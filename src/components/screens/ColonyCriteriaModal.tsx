import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { ColonyCriterion } from '@/engine/colony.types';
import { COLONY_CONSTANTS } from '@/engine/constants';

export interface ColonyCriteriaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bodyName: string;
  criteria: readonly ColonyCriterion[];
}

function CriterionRow({ criterion }: { criterion: ColonyCriterion }) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-border/50 py-2 last:border-0">
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-foreground">{criterion.label}</p>
        {criterion.reason ? (
          <p className="text-xs text-muted-foreground">{criterion.reason}</p>
        ) : null}
      </div>
      <StatusBadge tone={criterion.met ? 'success' : 'danger'} compact>
        {criterion.met ? 'Met' : 'Not yet'}
      </StatusBadge>
    </li>
  );
}

/** Explains what a mining colony is and which rules the body does not meet yet. */
export function ColonyCriteriaModal({
  open,
  onOpenChange,
  bodyName,
  criteria,
}: ColonyCriteriaModalProps) {
  return (
    <ModalSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="adaptive"
      title="Mining colony"
      description={`A mining colony pays a profit share of the elements mined on a body, every hour. It costs ${COLONY_CONSTANTS.ESTABLISH_COST_CR} CR upfront, then the share counts up from 0% while you stay in orbit — leave at ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% or more to lock it in. Before you can build one on ${bodyName}:`}
      primaryActionLabel="Got it"
      onPrimaryAction={() => onOpenChange(false)}
    >
      <ul aria-label="Colony criteria" className="w-full">
        {criteria.map((criterion) => (
          <CriterionRow key={criterion.id} criterion={criterion} />
        ))}
      </ul>
    </ModalSheet>
  );
}
