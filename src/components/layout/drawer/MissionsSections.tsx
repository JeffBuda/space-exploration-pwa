import { useState } from 'react';
import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { WhereNextCard } from '@/components/codex/WhereNextCard';
import { MenuRow } from '@/components/elements/MenuRow';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { AchievementsViewModel, AchievementViewItem } from '@/lib/achievements';
import type { WhereNextView } from '@/lib/codexView';
import type { ContractFocus } from '@/lib/contractFocus';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';

function AchievementRow({
  item,
  index,
  onClick,
}: {
  item: AchievementViewItem;
  index: number;
  onClick: () => void;
}) {
  const { spec, unlocked, isNextGoal } = item;

  return (
    <MenuRow
      icon={
        <StatusBadge
          tone={unlocked ? 'success' : 'neutral'}
          compact
          className="w-8 shrink-0 text-center"
        >
          {index + 1}
        </StatusBadge>
      }
      title={spec.title}
      subtitle={spec.goalDescription}
      trailing={
        <div className="flex shrink-0 items-center gap-2">
          <StatusBadge tone={unlocked ? 'success' : 'neutral'} compact>
            {unlocked ? 'Unlocked' : 'Locked'}
          </StatusBadge>
          {isNextGoal ? (
            <StatusBadge tone="caution" compact>
              Next Goal
            </StatusBadge>
          ) : null}
        </div>
      }
      onClick={onClick}
      ariaLabel={`${spec.title}. ${spec.goalDescription}. ${unlocked ? 'Unlocked' : 'Locked'}.`}
      className={cn(isNextGoal && 'ring-1 ring-primary/50')}
    />
  );
}

/** The detail modal for one milestone: what the mission is and why it matters for winning. */
export function MilestoneDetail({
  item,
  onClose,
}: {
  item: AchievementViewItem;
  onClose: () => void;
}) {
  const { spec, unlocked } = item;
  return (
    <ModalSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={spec.title}
      description={spec.mission}
      primaryActionLabel="Done"
      onPrimaryAction={onClose}
      secondaryActionLabel=""
    >
      <div className="space-y-3">
        <StatusBadge tone={unlocked ? 'success' : 'neutral'} compact>
          {unlocked ? 'Achieved' : 'Locked'}
        </StatusBadge>
        <p className="text-label font-medium text-foreground">Why it matters</p>
        <p className="text-label text-muted-foreground">{spec.howItHelps}</p>
      </div>
    </ModalSheet>
  );
}

/** Milestones progress: the unlocked count, the overall meter and the completion message. */
export function MilestonesSummary({ viewModel }: { viewModel: AchievementsViewModel }) {
  const { unlockedCount, totalCount } = viewModel;
  const progressPercent = totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0;
  return (
    <div className="rounded-lg border border-border/50 bg-background/20 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-secondary-foreground">Milestone Progress</p>
        <StatusBadge tone={unlockedCount === totalCount ? 'success' : 'neutral'} compact>
          {unlockedCount} / {totalCount} Unlocked
        </StatusBadge>
      </div>
      <ProgressMeter value={progressPercent} label="Overall Progress" showValue />
      {unlockedCount === totalCount ? (
        <p className="mt-2 text-label font-medium text-success">
          All milestones achieved! Periodic Table Master unlocked.
        </p>
      ) : null}
    </div>
  );
}

/** The milestones in ascending difficulty order; tapping a row opens its detail modal. */
export function MilestoneList({ viewModel }: { viewModel: AchievementsViewModel }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openItem = viewModel.items.find((item) => item.spec.id === openId);

  return (
    <div className="space-y-1.5">
      {viewModel.items.map((item, index) => (
        <AchievementRow
          key={item.spec.id}
          item={item}
          index={index}
          onClick={() => setOpenId(item.spec.id)}
        />
      ))}
      {openItem ? <MilestoneDetail item={openItem} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

/** The Milestones sub-tab: the progress summary above the ordered milestone list. */
export function MilestonesSection({ viewModel }: { viewModel: AchievementsViewModel }) {
  return (
    <div className="space-y-3">
      <MilestonesSummary viewModel={viewModel} />
      <MilestoneList viewModel={viewModel} />
    </div>
  );
}

function NextGoalCard({ nextGoal }: { nextGoal: AchievementViewItem | null }) {
  if (!nextGoal) return null;
  return (
    <section
      aria-label="Next goal"
      className="rounded-md border border-primary/30 bg-primary/10 p-2"
    >
      <p className="text-label font-medium text-primary">Next Goal</p>
      <p className="text-label font-medium text-foreground">{nextGoal.spec.title}</p>
      <p className="text-label text-muted-foreground">{nextGoal.spec.goalDescription}</p>
    </section>
  );
}

const SAME_NAME: SystemNameResolver = (id) => id;

export interface NextSectionProps {
  viewModel: AchievementsViewModel;
  /** Accepted contracts; omitted where the Next sub-tab has no contracts to show. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  focus?: ContractFocus;
  /** Hands in a contract that is due here; without it a due contract's card has no Complete Delivery. */
  onComplete?: (contractId: string) => void;
  /** The advisor's picks; the card shows only when the shell can plot a route. */
  whereNext?: readonly WhereNextView[];
  onGoToDestination?: (nodeId: string) => void;
}

/** The Next sub-tab: contracts in flight, the next milestone, and where to go next. */
export function NextSection({
  viewModel,
  contracts,
  nameOf,
  focus,
  onComplete,
  whereNext,
  onGoToDestination,
}: NextSectionProps) {
  return (
    <div className="space-y-3">
      {contracts ? (
        <ActiveContractsPanel
          items={contracts}
          nameOf={nameOf ?? SAME_NAME}
          focus={focus}
          onComplete={onComplete}
        />
      ) : null}
      <NextGoalCard nextGoal={viewModel.nextGoal} />
      {onGoToDestination ? (
        <WhereNextCard picks={whereNext ?? []} onGo={onGoToDestination} />
      ) : null}
    </div>
  );
}
