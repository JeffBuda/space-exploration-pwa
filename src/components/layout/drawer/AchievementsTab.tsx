import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { AchievementsViewModel, AchievementViewItem } from '@/lib/achievements';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import { ElementCodex } from './ElementCodex';

export type { AchievementsViewModel };

interface AchievementsTabProps {
  /** Pre-computed view model from selectAchievementsViewModel. */
  viewModel: AchievementsViewModel;
  /** Atomic numbers discovered so far, for the 118-element Periodic Table grid. */
  discoveredElementIds?: readonly number[];
  hintedElementIds?: readonly number[];
  hintSources?: Readonly<Record<number, CodexHint>>;
  whereNext?: readonly WhereNextView[];
  onGoToDestination?: (nodeId: string) => void;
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

/**
 * AchievementsTab — shows the progress summary, the
 * 118-element Periodic Table discovery grid, then all 13 milestones in ascending difficulty
 * order with status. The whole tab scrolls as one (no nested scroll area).
 */
export function AchievementsTab({
  viewModel,
  discoveredElementIds = [],
  hintedElementIds = [],
  hintSources,
  whereNext,
  onGoToDestination,
}: AchievementsTabProps) {
  const { items, unlockedCount, totalCount, nextGoal } = viewModel;
  const progressPercent = totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0;

  return (
    <div className="space-y-3">
      {/* Header summary */}
      <div className="rounded-lg border border-border/50 bg-background/20 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-medium text-secondary-foreground">Milestone Progress</p>
          <StatusBadge tone={unlockedCount === totalCount ? 'success' : 'neutral'} compact>
            {unlockedCount} / {totalCount} Unlocked
          </StatusBadge>
        </div>
        <ProgressMeter value={progressPercent} label="Overall Progress" showValue />
        {nextGoal ? (
          <div className="mt-2 rounded-md border border-primary/30 bg-primary/10 p-2">
            <p className="text-label font-medium text-primary">Next Goal</p>
            <p className="text-label font-medium text-foreground">{nextGoal.spec.title}</p>
            <p className="text-label text-muted-foreground">{nextGoal.spec.goalDescription}</p>
          </div>
        ) : null}
        {unlockedCount === totalCount && (
          <p className="mt-2 text-label font-medium text-success">
            All milestones achieved! Periodic Table Master unlocked.
          </p>
        )}
      </div>

      {/* Periodic Table discovery grid (formerly the Codex tab) */}
      <ElementCodex
        discoveredElementIds={discoveredElementIds}
        hintedElementIds={hintedElementIds}
        hintSources={hintSources}
        whereNext={whereNext}
        onGoToDestination={onGoToDestination}
      />

      {/* Ordered achievement list */}
      <div className="space-y-1.5">
        {items.map((item, index) => (
          <AchievementRow key={item.spec.id} item={item} index={index} />
        ))}
      </div>
    </div>
  );
}
