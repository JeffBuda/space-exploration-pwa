import type { AchievementsViewModel } from '@/lib/achievements';
import type { DrawerTabId } from '@/lib/featureFlags';
import { AchievementsTab } from './AchievementsTab';
import { ElementCodex } from './ElementCodex';
import { MilestonesSection, NextSection } from './MissionsSections';
import type { BottomDrawerTabData } from './drawerTabData';

/** The Missions tab's sub-tabs: Milestones, Next (contracts, next goal, where next) and Elements. */
export type MissionsPanelId = Extract<DrawerTabId, 'achievements' | 'next' | 'elements'>;

const NO_ACHIEVEMENTS: AchievementsViewModel = {
  items: [],
  unlockedCount: 0,
  totalCount: 0,
  nextGoal: null,
};

function achievementsOf(data: BottomDrawerTabData): AchievementsViewModel {
  return data.achievementsViewModel ?? NO_ACHIEVEMENTS;
}

export function renderMissionsPanel(panel: MissionsPanelId, data: BottomDrawerTabData) {
  switch (panel) {
    case 'achievements':
      return <MilestonesSection viewModel={achievementsOf(data)} />;
    case 'next':
      return (
        <NextSection
          viewModel={achievementsOf(data)}
          contracts={data.contracts}
          nameOf={data.systemNameOf}
          focus={data.contractFocus}
          onComplete={data.onCompleteContract}
          whereNext={data.whereNext}
          onGoToDestination={data.onGoToDestination}
        />
      );
    case 'elements':
      return (
        <ElementCodex
          discoveredElementIds={data.discoveredElementIds ?? []}
          hintedElementIds={data.hintedElementIds}
          hintSources={data.hintSources}
        />
      );
  }
}

/** The whole Goals panel (desktop deck): every Missions part in one scroll surface. */
export function renderAchievementsPanel(data: BottomDrawerTabData) {
  return (
    <AchievementsTab
      viewModel={achievementsOf(data)}
      contracts={data.contracts}
      nameOf={data.systemNameOf}
      focus={data.contractFocus}
      onComplete={data.onCompleteContract}
      discoveredElementIds={data.discoveredElementIds}
      hintedElementIds={data.hintedElementIds}
      hintSources={data.hintSources}
      whereNext={data.whereNext}
      onGoToDestination={data.onGoToDestination}
    />
  );
}
