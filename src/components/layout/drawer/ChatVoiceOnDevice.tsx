import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import type { OnDeviceVoiceStatus } from '@/hooks/onDeviceVoiceTypes';

/** The one-time question before the voice model downloads: nothing is fetched until the player agrees. */
export function VoiceDownloadConsent({ onDevice }: { onDevice: OnDeviceVoiceStatus }) {
  return (
    <>
      <ActionButton
        variant="default"
        className="min-h-[48px] flex-1 xl:min-h-[44px]"
        aria-label={`Download the ${String(onDevice.downloadMegabytes)} megabyte voice model`}
        onClick={onDevice.confirmDownload}
      >
        Download {onDevice.downloadMegabytes} MB
      </ActionButton>
      <ActionButton
        variant="outline"
        className="min-h-[44px] shrink-0"
        aria-label="Not now, type instead"
        onClick={onDevice.declineDownload}
      >
        Not now
      </ActionButton>
    </>
  );
}

export function VoiceDownloadProgress({ progress }: { progress: number }) {
  return (
    <ProgressMeter
      className="pb-2"
      value={Math.round(progress * 100)}
      ariaLabel="Voice model download"
    />
  );
}
