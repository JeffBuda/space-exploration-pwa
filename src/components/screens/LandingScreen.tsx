import { useState, useCallback } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { Shield, ShieldAlert, ArrowLeft } from 'lucide-react';

export interface LandingScreenProps {
  bodyName: string;
  safety: 'safe' | 'unsafe';
  landingDuration: number;
  onBackToOrbit?: () => void;
  onLand?: () => void;
  onLeave?: () => void;
  onUnsafeRecovery?: () => void;
}

function SafetyBadge({ safety }: { safety: 'safe' | 'unsafe' }) {
  if (safety === 'unsafe') {
    return (
      <StatusBadge tone="destructive" compact>
        <ShieldAlert className="h-3 w-3" /> Unsafe
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="active" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  );
}

function LandingHeader({ bodyName, safety }: { bodyName: string; safety: 'safe' | 'unsafe' }) {
  return (
    <div className="flex items-center gap-2 text-center">
      <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
      <SafetyBadge safety={safety} />
    </div>
  );
}

function LandingBottom({
  isLanding,
  landProgress,
  onBackToOrbit,
  onLand,
}: {
  isLanding: boolean;
  landProgress: number;
  onBackToOrbit?: () => void;
  onLand?: () => void;
}) {
  if (isLanding) {
    return (
      <ProgressMeter
        value={landProgress}
        label="Landing"
        showValue
        accelerateTail
        className="w-full"
      />
    );
  }
  return (
    <div className="flex w-full flex-wrap gap-2">
      <ActionButton variant="secondary" className="flex-1" onClick={onBackToOrbit}>
        Scan
      </ActionButton>
      <ActionButton variant="default" className="flex-1" onClick={onLand}>
        Land
      </ActionButton>
    </div>
  );
}

function LandingUnsafeModal({
  open,
  onAccept,
  onClose,
}: {
  open: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <ModalSheet
      title="Unsafe Recovery"
      description="Ship destroyed — Cargo Hold wiped."
      primaryActionLabel="Accept Tow to Nearest Spaceport"
      onPrimaryAction={onAccept}
      onSecondaryAction={onClose}
      explicitDismiss
    >
      <p className="text-sm text-warning">All cargo lost. Ship towed to nearest Spaceport.</p>
    </ModalSheet>
  );
}

/**
 * LandingScreen — descent staging and active countdown (LANDING_APPROACH / BODY_LANDING).
 * Safe vs Unsafe toggle, Land (cadence acceleration), Scan, Leave.
 * Completing landing on Unsafe triggers UnsafeRecoveryModal.
 */
export function LandingScreen({
  bodyName = 'Mars',
  safety = 'safe',
  landingDuration = 20,
  onBackToOrbit,
  onLand,
  onLeave,
  onUnsafeRecovery,
}: LandingScreenProps) {
  const [landProgress, setLandProgress] = useState(0);
  const [isLanding, setIsLanding] = useState(false);
  const [showUnsafeModal, setShowUnsafeModal] = useState(false);

  const handleLand = useCallback(() => {
    if (isLanding) return;
    setIsLanding(true);
    let progress = 0;
    const interval = setInterval(
      () => {
        progress += 10;
        if (progress >= 100) {
          setLandProgress(100);
          setIsLanding(false);
          onLand?.();
          if (safety === 'unsafe') {
            setShowUnsafeModal(true);
          }
          clearInterval(interval);
        } else {
          setLandProgress(progress);
        }
      },
      (landingDuration * 1000) / 100
    );
  }, [isLanding, landingDuration, onLand, safety]);

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <LandingHeader bodyName={bodyName} safety={safety} />
      <LandingBottom
        isLanding={isLanding}
        landProgress={landProgress}
        onBackToOrbit={onBackToOrbit}
        onLand={onLand}
      />
      <ActionButton variant="outline" className="w-full" onClick={onLeave}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Leave
      </ActionButton>
      <LandingUnsafeModal
        open={showUnsafeModal}
        onAccept={() => {
          setShowUnsafeModal(false);
          onUnsafeRecovery?.();
        }}
        onClose={() => setShowUnsafeModal(false)}
      />
    </div>
  );
}
