import { TopHudBar } from '@/components/game/TopHudBar';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { Shield, ShieldAlert, ArrowLeft } from 'lucide-react';

const SCAN_DURATION_SECONDS = 30;

export interface OrbitingScreenProps {
  /** HUD bar: contextual screen name (e.g. "Orbiting Earth in Sol") */
  systemName: string;
  /** HUD bar: current credits */
  credits: number;
  /** HUD bar: current energy */
  energy: number;
  bodyName: string;
  /** Whether the body has been scanned (Safe/Unsafe + minables revealed). */
  isScanned: boolean;
  /** Safe/Unsafe classification — only shown when isScanned. */
  safety?: 'safe' | 'unsafe';
  /** Pre-scan spectral resource hints (element symbols). */
  spectralHints: string[];
  /** Exact minable Periodic Table elements — only populated when isScanned. */
  minableElements: PeriodicElement[];
  /** Current scan progress (0-100). */
  scanProgress: number;
  /** Whether scan is complete. */
  scanComplete: boolean;
  /** Remaining seconds until scan completes. */
  scanRemainingSeconds: number;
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
  scanProgress,
  scanComplete,
  scanRemainingSeconds,
}: {
  hints: string[];
  scanProgress: number;
  scanComplete: boolean;
  scanRemainingSeconds: number;
}) {
  return (
    <>
      <SpectralHintsPanel hints={hints} />
      <div className="text-[10px] text-muted-foreground">
        {scanComplete ? 'Scan Complete' : 'Scanning…'}
      </div>
      <ProgressMeter label="Scan" value={scanProgress} showValue className="w-full" />
      {scanComplete && (
        <div className="w-full rounded-lg border border-success bg-success-bg p-3">
          <p className="text-xs font-medium text-success">Scan Complete — Resources Identified</p>
        </div>
      )}
    </>
  );
}

/**
 * OrbitingScreen — focused orbital view around a celestial body.
 * Pre-scan: spectral hints only, Safe/Unsafe hidden.
 * Scan timer state lives in engine (updated by centralized TICK).
 * Cadence clicker dispatches TIME_SKIP_CLICK to accelerate scan.
 * Post-scan: minable elements revealed.
 * CTA buttons are rendered via the Screen's actionDock prop.
 */
// eslint-disable-next-line complexity
export function OrbitingScreen({
  systemName,
  credits,
  energy,
  bodyName = 'Earth',
  isScanned = false,
  safety,
  spectralHints = [],
  minableElements = [],
  scanProgress = 0,
  scanComplete = false,
  scanRemainingSeconds = 0,
}: OrbitingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar systemName={systemName} credits={credits} energy={energy} />
      <div className="flex items-center gap-2 text-center">
        <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
        {isScanned && safety ? <BodyClassification safety={safety} /> : null}
      </div>

      {!isScanned ? (
        <PreScanPanel
          hints={spectralHints}
          scanProgress={scanProgress}
          scanComplete={scanComplete}
          scanRemainingSeconds={scanRemainingSeconds}
        />
      ) : (
        <ScannedElementsPanel elements={minableElements} />
      )}
    </div>
  );
}

export interface OrbitingActionDockProps {
  /** Whether the body has been scanned. */
  isScanned: boolean;
  /** Current remaining scan seconds (from engine state). */
  scanRemainingSeconds: number;
  /** Whether scan is complete. */
  scanComplete: boolean;
  /** Fired when the player taps Accelerate Scan (dispatches TIME_SKIP_CLICK). */
  onTimeSkip?: (comboTier: number) => void;
  /** Fired when the player taps Approach / Prepare Landing. */
  onApproachLanding?: () => void;
  /** Fired when the player taps Back to System. */
  onBackToSystem?: () => void;
}

/**
 * OrbitingActionDock — state-change action bar for orbiting body.
 * Reads scan timer from engine state (via props). Cadence clicker dispatches
 * TIME_SKIP_CLICK to accelerate scan.
 * Renders:
 * - CadenceClickerButton for Accelerate Scan (pre-scan, while scanning)
 * - Approach / Prepare Landing (post-scan)
 * - Back to System (always)
 */
// eslint-disable-next-line complexity
export function OrbitingActionDock({
  isScanned,
  scanRemainingSeconds = 0,
  scanComplete = false,
  onTimeSkip,
  onApproachLanding,
  onBackToSystem,
}: OrbitingActionDockProps) {
  const progress =
    SCAN_DURATION_SECONDS > 0
      ? ((SCAN_DURATION_SECONDS - scanRemainingSeconds) / SCAN_DURATION_SECONDS) * 100
      : 100;
  const complete = scanComplete || scanRemainingSeconds <= 0 || isScanned;

  return (
    <div className="flex w-full flex-col gap-2">
      {!isScanned && !complete && onTimeSkip && (
        <CadenceClickerButton
          label="Accelerate Scan"
          onTap={onTimeSkip}
          className="min-h-[48px] w-full min-w-[44px]"
        />
      )}
      {isScanned && onApproachLanding && (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onApproachLanding}
        >
          Approach / Prepare Landing
        </ActionButton>
      )}
      <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to System
      </ActionButton>
    </div>
  );
}
