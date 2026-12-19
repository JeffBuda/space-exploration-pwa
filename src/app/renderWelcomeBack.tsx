import { formatElapsedDurationDHMS, type OfflineResolution } from '@/engine/offlineProgression';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';
import type { SystemNameResolver } from '@/lib/contractView';
import { buildAwayReport } from '@/app/awayReport';

export interface RenderWelcomeBackPanelProps {
  welcomeBack: OfflineResolution;
  acknowledgeWelcomeBack: () => void;
  nameOf: SystemNameResolver;
}

export function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  nameOf,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationDHMS={formatElapsedDurationDHMS(welcomeBack.elapsedSeconds)}
      sections={buildAwayReport(welcomeBack, nameOf)}
    />
  );
}
