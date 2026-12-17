import type { AchievementsViewModel } from '@/lib/achievements';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import { ElementCodex } from './ElementCodex';
import { MilestoneList, MilestonesSummary, NextSection } from './MissionsSections';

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

/**
 * AchievementsTab — the whole Goals panel for the desktop deck, as one scroll surface: the
 * milestone progress, the next goal and where next, the 118-element table, then the milestones.
 * The phone's Missions tab shows the same parts as three sub-tabs instead.
 */
export function AchievementsTab({
  viewModel,
  discoveredElementIds = [],
  hintedElementIds = [],
  hintSources,
  whereNext,
  onGoToDestination,
}: AchievementsTabProps) {
  return (
    <div className="space-y-3">
      <MilestonesSummary viewModel={viewModel} />
      <NextSection
        viewModel={viewModel}
        whereNext={whereNext}
        onGoToDestination={onGoToDestination}
      />
      <ElementCodex
        discoveredElementIds={discoveredElementIds}
        hintedElementIds={hintedElementIds}
        hintSources={hintSources}
      />
      <MilestoneList viewModel={viewModel} />
    </div>
  );
}
