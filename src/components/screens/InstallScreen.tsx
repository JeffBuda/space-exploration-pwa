import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Smartphone, Share2 } from 'lucide-react';

/**
 * InstallScreen — blocks non-standalone mobile Safari (pre-game gate).
 * Step-by-step Share -> "Add to Home Screen" instructions plus a
 * "How to Install Guide" button.
 */
export function InstallScreen() {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <h1 className="text-title font-semibold text-foreground">Install Space Explorer</h1>
      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10">
        <Share2 className="h-8 w-8 text-primary" />
      </div>
      <div className="space-y-2">
        <StatusBadge tone="caution" compact className="font-bold">
          Install Required
        </StatusBadge>
        <p className="text-center text-sm leading-relaxed text-foreground">
          Play on iOS? Add Space Explorer to your Home Screen to play offline and avoid Safari's
          7-day storage wipe.
        </p>
      </div>
      <div className="grid gap-2 text-label text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>1.</span>
          <span>Tap Share</span>
        </div>
        <div className="flex items-center gap-2">
          <span>2.</span>
          <span>Scroll to "Add to Home Screen"</span>
        </div>
        <div className="flex items-center gap-2">
          <span>3.</span>
          <span>Tap Add → launch standalone</span>
        </div>
      </div>
    </div>
  );
}

export interface InstallActionDockProps {
  onHowToInstall?: () => void;
  onDismiss?: () => void;
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures?: boolean;
}

/** InstallActionDock — How to Install Guide (WIP) + Later CTAs for the Screen action dock. */
export function InstallActionDock({
  onHowToInstall,
  onDismiss,
  showWipFeatures = false,
}: InstallActionDockProps) {
  return (
    <div className="flex w-full gap-2">
      {showWipFeatures ? (
        <ActionButton variant="default" className="min-h-[48px] flex-1" onClick={onHowToInstall}>
          <Smartphone className="mr-2 h-4 w-4" /> How to Install Guide
          <StatusBadge tone="caution" compact className="ml-2">
            WIP
          </StatusBadge>
        </ActionButton>
      ) : null}
      <ActionButton variant="ghost" className="min-h-[48px] flex-1" onClick={onDismiss}>
        Later
      </ActionButton>
    </div>
  );
}
