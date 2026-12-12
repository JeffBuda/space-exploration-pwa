import { formatElapsedDurationDHMS, type OfflineResolution } from '@/engine/offlineProgression';
import { WelcomeBackModal } from '@/components/screens/WelcomeBackModal';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import type { SystemNameResolver } from '@/lib/contractView';
import { buildAwayReport, resolveAwayCta } from '@/app/awayReport';

export interface RenderWelcomeBackPanelProps {
  welcomeBack: OfflineResolution;
  acknowledgeWelcomeBack: () => void;
  nameOf: SystemNameResolver;
  /** The Next strip for the resolved state; its title and action become the primary button. */
  strip: ObjectiveStripProps | undefined;
}

export function renderWelcomeBackPanel({
  welcomeBack,
  acknowledgeWelcomeBack,
  nameOf,
  strip,
}: RenderWelcomeBackPanelProps): React.ReactNode {
  return (
    <WelcomeBackModal
      open
      onClose={acknowledgeWelcomeBack}
      offlineDurationDHMS={formatElapsedDurationDHMS(welcomeBack.elapsedSeconds)}
      sections={buildAwayReport(welcomeBack, nameOf)}
      cta={resolveAwayCta(welcomeBack, strip, acknowledgeWelcomeBack) ?? undefined}
    />
  );
}
