import { formatElapsedDurationDHMS, type OfflineResolution } from '@/engine/offlineProgression';
import {
  WelcomeBackModal,
  type WelcomeBackExpiredContract,
} from '@/components/screens/WelcomeBackModal';

export interface RenderWelcomeBackPanelProps {
  welcomeBack: OfflineResolution;
  acknowledgeWelcomeBack: () => void;
  line1: string;
  expiredContracts: WelcomeBackExpiredContract[];
}

export function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  line1,
  expiredContracts,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationDHMS={formatElapsedDurationDHMS(welcomeBack.elapsedSeconds)}
      line1={line1}
      expiredContracts={expiredContracts}
    />
  );
}
