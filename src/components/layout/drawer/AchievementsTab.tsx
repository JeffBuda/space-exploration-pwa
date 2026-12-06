import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { AchievementsViewModel, AchievementViewItem } from '@/lib/achievements';

export type { AchievementsViewModel };

interface AchievementsTabProps {
  /** Pre-computed view model from selectAchievementsViewModel. */
  viewModel: AchievementsViewModel;
}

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
        tone={unlocked ? 'active' : 'inactive'}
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
            <StatusBadge tone="alert" compact>
              Next Goal
            </StatusBadge>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">{spec.goalDescription}</p>
      </div>

      {/* Status badge */}
      <StatusBadge tone={unlocked ? 'active' : 'inactive'} compact className="shrink-0">
        {unlocked ? 'Unlocked' : 'Locked'}
      </StatusBadge>
    </div>
  );
}

/**
 * AchievementsTab — displays all 13 milestones in ascending difficulty order.
 * Shows progress summary, next goal callout, and the ordered list with status.
 */
export function AchievementsTab({ viewModel }: AchievementsTabProps) {
  const { items, unlockedCount, totalCount, nextGoal } = viewModel;
  const progressPercent = totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0;

  return (
    <div className="space-y-3">
      {/* Header summary */}
      <div className="rounded-lg border border-border/50 bg-background/20 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-medium text-secondary-foreground">Milestone Progress</p>
          <StatusBadge tone={unlockedCount === totalCount ? 'active' : 'default'} compact>
            {unlockedCount} / {totalCount} Unlocked
          </StatusBadge>
        </div>
        <ProgressMeter value={progressPercent} label="Overall Progress" showValue />
        {nextGoal ? (
          <div className="mt-2 rounded-md border border-primary/30 bg-primary/10 p-2">
            <p className="text-[10px] font-medium text-primary">Next Goal</p>
            <p className="text-[11px] font-medium text-primary-foreground">{nextGoal.spec.title}</p>
            <p className="text-[10px] text-primary-foreground/80">
              {nextGoal.spec.goalDescription}
            </p>
          </div>
        ) : null}
        {unlockedCount === totalCount && (
          <p className="mt-2 text-[11px] font-medium text-success">
            All milestones achieved! Periodic Table Master unlocked.
          </p>
        )}
      </div>

      {/* Ordered achievement list */}
      <div className="max-h-[400px] space-y-1.5 overflow-y-auto overscroll-contain">
        {items.map((item, index) => (
          <AchievementRow key={item.spec.id} item={item} index={index} />
        ))}
      </div>
    </div>
  );
}
