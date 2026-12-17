import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { WhereNextCard } from '@/components/codex/WhereNextCard';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { AchievementsViewModel, AchievementViewItem } from '@/lib/achievements';
import type { WhereNextView } from '@/lib/codexView';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';

function AchievementRow({ item, index }: { item: AchievementViewItem; index: number }) {
  const { spec, unlocked, isNextGoal } = item;

  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border p-2 transition-colors',
        unlocked ? 'border-success/30 bg-success-bg/20' : 'border-border bg-card',
        isNextGoal && 'ring-1 ring-primary/50'
      )}
    >
      {/* Order badge */}
      <StatusBadge
        tone={unlocked ? 'success' : 'neutral'}
        compact
        className="w-8 shrink-0 text-center"
      >
        {index + 1}
      </StatusBadge>

      {/* Title and description */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className={cn(
              'truncate font-medium',
              unlocked ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {spec.title}
          </p>
          {isNextGoal ? (
            <StatusBadge tone="caution" compact>
              Next Goal
            </StatusBadge>
          ) : null}
        </div>
        <p className="truncate text-label text-muted-foreground">{spec.goalDescription}</p>
      </div>

      {/* Status badge */}
      <StatusBadge tone={unlocked ? 'success' : 'neutral'} compact className="shrink-0">
        {unlocked ? 'Unlocked' : 'Locked'}
      </StatusBadge>
    </div>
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

/** The milestones in ascending difficulty order, each with its status. */
export function MilestoneList({ viewModel }: { viewModel: AchievementsViewModel }) {
  return (
    <div className="space-y-1.5">
      {viewModel.items.map((item, index) => (
        <AchievementRow key={item.spec.id} item={item} index={index} />
      ))}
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
  /** The advisor's picks; the card shows only when the shell can plot a route. */
  whereNext?: readonly WhereNextView[];
  onGoToDestination?: (nodeId: string) => void;
}

/** The Next sub-tab: contracts in flight, the next milestone, and where to go next. */
export function NextSection({
  viewModel,
  contracts,
  nameOf,
  whereNext,
  onGoToDestination,
}: NextSectionProps) {
  return (
    <div className="space-y-3">
      {contracts ? <ActiveContractsPanel items={contracts} nameOf={nameOf ?? SAME_NAME} /> : null}
      <NextGoalCard nextGoal={viewModel.nextGoal} />
      {onGoToDestination ? (
        <WhereNextCard picks={whereNext ?? []} onGo={onGoToDestination} />
      ) : null}
    </div>
  );
}
