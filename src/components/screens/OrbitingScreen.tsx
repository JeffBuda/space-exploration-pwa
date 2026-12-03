import { useCallback } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { Shield, ShieldAlert } from 'lucide-react';

const SCAN_DURATION_SECONDS = 30;

export interface OrbitingScreenProps {
  bodyName: string;
  /** Whether the body has been scanned (Safe/Unsafe + minables revealed). */
  isScanned: boolean;
  /** Safe/Unsafe classification — only shown when isScanned. */
  safety?: 'safe' | 'unsafe';
  /** Pre-scan spectral resource hints (element symbols). */
  spectralHints: string[];
  /** Exact minable Periodic Table elements — only populated when isScanned. */
  minableElements: PeriodicElement[];
  onScanComplete?: () => void;
  onApproachLanding?: () => void;
  onBackToSystem?: () => void;
}

function BodyClassification({ safety }: { safety: 'safe' | 'unsafe' }) {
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

function SpectralHintsPanel({ hints }: { hints: string[] }) {
  return (
    <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
      <p className="mb-2 text-xs font-medium text-secondary-foreground">Spectral Hints</p>
      <div className="flex flex-wrap gap-1">
        {hints.map((s) => (
          <StatusBadge key={s} tone="secondary" compact>
            {s}
          </StatusBadge>
        ))}
      </div>
    </div>
  );
}

function rarityTone(rarity: PeriodicElement['rarity']) {
  switch (rarity) {
    case 'common':
    case 'uncommon':
      return 'secondary';
    case 'rare':
      return 'alert';
    case 'epic':
    case 'legendary':
      return 'destructive';
  }
}

function MinableElementRow({
  element,
  cycleSeconds,
}: {
  element: PeriodicElement;
  cycleSeconds: number;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-background/20 px-2 py-1.5">
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" compact className="font-mono font-bold">
          {element.symbol}
        </StatusBadge>
        <span className="text-xs text-foreground">{element.name}</span>
      </div>
      <div className="flex items-center gap-1">
        <StatusBadge tone={rarityTone(element.rarity)} compact className="text-[10px]">
          {element.rarity}
        </StatusBadge>
        <StatusBadge tone="secondary" compact className="font-mono text-[10px]">
          {formatDuration(cycleSeconds)}
        </StatusBadge>
      </div>
    </div>
  );
}

function ScannedElementsPanel({ elements }: { elements: PeriodicElement[] }) {
  return (
    <div className="w-full space-y-1">
      <p className="text-xs font-medium text-secondary-foreground">Minable Elements</p>
      <div className="space-y-0.5">
        {elements.map((element) => (
          <MinableElementRow
            key={element.symbol}
            element={element}
            cycleSeconds={cycleDurationForRarity(element.rarity)}
          />
        ))}
      </div>
    </div>
  );
}

function PreScanPanel({
  hints,
  isRunning,
  complete,
  secondsRemaining,
  onTap,
}: {
  hints: string[];
  isRunning: boolean;
  complete: boolean;
  secondsRemaining: number;
  onTap: (skip: number) => void;
}) {
  return (
    <>
      <SpectralHintsPanel hints={hints} />
      <div className="text-[10px] text-muted-foreground">
        {isRunning ? 'Scanning…' : 'Awaiting scan start'}
      </div>
      <ProgressMeter
        label="Scan"
        value={((SCAN_DURATION_SECONDS - secondsRemaining) / SCAN_DURATION_SECONDS) * 100}
        showValue
        className="w-full"
      />
      {complete ? (
        <div className="w-full rounded-lg border border-success bg-success-bg p-3">
          <p className="text-xs font-medium text-success">Scan Complete — Resources Identified</p>
        </div>
      ) : null}
      <CadenceClickerButton label="Accelerate Scan" onTap={onTap} disabled={complete} />
    </>
  );
}

/**
 * OrbitingScreen — focused orbital view around a celestial body.
 * Pre-scan: spectral hints only, Safe/Unsafe hidden, Approach Landing disabled.
 * Tap Accelerate Scan to run the foreground scan timer (requestAnimationFrame
 * deltas + exponential time-skip clicker); at 0 the parent dispatches
 * START_OR_ADVANCE_SCAN, revealing Safe/Unsafe status and minable elements.
 * Post-scan: Approach Landing enabled once scanned.
 *
 * The scan meter and Accelerate Scan clicker stay in the scrollable middle
 * area; Approach Landing (primary) and Back to System (secondary) live in the
 * action dock.
 */
export function OrbitingScreen({
  bodyName = 'Earth',
  isScanned = false,
  safety,
  spectralHints = [],
  minableElements = [],
  onScanComplete,
  onApproachLanding,
  onBackToSystem,
}: OrbitingScreenProps) {
  const scan = useCountdownTimer({
    durationSeconds: SCAN_DURATION_SECONDS,
    onComplete: () => {
      onScanComplete?.();
    },
  });
  const complete = scan.remainingSeconds <= 0;

  const handleScanTap = useCallback(
    (skip: number) => {
      if (!scan.isRunning) scan.start();
      scan.advance(skip);
    },
    [scan]
  );

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex items-center gap-2 text-center">
        <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
        {isScanned && safety ? <BodyClassification safety={safety} /> : null}
      </div>

      {!isScanned ? (
        <PreScanPanel
          hints={spectralHints}
          isRunning={scan.isRunning}
          complete={complete}
          secondsRemaining={scan.remainingSeconds}
          onTap={handleScanTap}
        />
      ) : (
        <ScannedElementsPanel elements={minableElements} />
      )}
    </div>
  );
}

interface OrbitingScreenActionDockProps {
  onApproachLanding?: () => void;
  onBackToSystem?: () => void;
  isScanned: boolean;
}

/**
 * OrbitingScreenActionDock — state-change action bar for the orbiting screen.
 * Primary: Approach Landing (enabled after scan). Secondary: Back to System.
 */
export function OrbitingScreenActionDock({
  onApproachLanding,
  onBackToSystem,
  isScanned,
}: OrbitingScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full min-w-[44px]"
        disabled={!isScanned || !onApproachLanding}
        onClick={onApproachLanding}
      >
        Approach / Prepare Landing
      </ActionButton>
      {onBackToSystem && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onBackToSystem}
        >
          Back to System
        </ActionButton>
      )}
    </div>
  );
}
