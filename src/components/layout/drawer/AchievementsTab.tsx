import type { AchievementsViewModel } from '@/lib/achievements';
import type { ContractFocus } from '@/lib/contractFocus';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ElementCodex } from './ElementCodex';
import { MilestoneList, MilestonesSummary, NextSection } from './MissionsSections';

export type { AchievementsViewModel };

interface AchievementsTabProps {
  /** Pre-computed view model from selectAchievementsViewModel. */
  viewModel: AchievementsViewModel;
  /** Accepted contracts, with Complete Delivery once `onComplete` is given. */
  contracts?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  focus?: ContractFocus;
  onComplete?: (contractId: string) => void;
  /** Atomic numbers discovered so far, for the 118-element Periodic Table grid. */
  discoveredElementIds?: readonly number[];
}

/**
 * AchievementsTab — the whole Goals panel for the desktop deck, as one scroll surface: the
 * milestone progress, the contracts in flight, the next goal, the 118-element table, then the milestones.
 * The phone's Missions tab shows the same parts as three sub-tabs instead.
 */
export function AchievementsTab({
  viewModel,
  contracts,
  nameOf,
  focus,
  onComplete,
  discoveredElementIds = [],
}: AchievementsTabProps) {
  return (
    <div className="space-y-3">
      <MilestonesSummary viewModel={viewModel} />
      <NextSection
        viewModel={viewModel}
        contracts={contracts}
        nameOf={nameOf}
        focus={focus}
        onComplete={onComplete}
      />
      <ElementCodex discoveredElementIds={discoveredElementIds} />
      <MilestoneList viewModel={viewModel} />
    </div>
  );
}
