import { useCallback, useEffect, useRef, useState } from 'react';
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
 * Scan timer and cadence clicker are owned by OrbitingActionDock.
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
  /** Fired when the player taps Accelerate Scan (cadence clicker). */
  onScanComplete?: () => void;
  /** Fired when the player taps Approach / Prepare Landing. */
  onApproachLanding?: () => void;
  /** Fired when the player taps Back to System. */
  onBackToSystem?: () => void;
}

/**
 * OrbitingActionDock — state-change action bar for orbiting body.
 * Owns the scan timer and cadence clicker. Renders:
 * - CadenceClickerButton for Accelerate Scan (pre-scan, while scanning)
 * - Approach / Prepare Landing (post-scan)
 * - Back to System (always)
 */
export function OrbitingActionDock({
  isScanned,
  onScanComplete,
  onApproachLanding,
  onBackToSystem,
}: OrbitingActionDockProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(SCAN_DURATION_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [comboTier, setComboTier] = useState(0);
  const [secondsPerTap, setSecondsPerTap] = useState(1);
  const lastTapRef = useRef(0);
  const animationFrameRef = useRef(0);
  const startTimeRef = useRef(0);
  const tickRef = useRef<((now: number) => void) | null>(null);

  // Tick function stored in ref to avoid circular dependency
  const tick = useCallback(
    (now: number) => {
      if (!isRunning || isScanned) return;
      const elapsed = (now - startTimeRef.current) / 1000;
      const remaining = Math.max(0, SCAN_DURATION_SECONDS - elapsed);
      setRemainingSeconds(remaining);
      if (remaining <= 0) {
        setIsRunning(false);
        onScanComplete?.();
      } else {
        const currentTick = tickRef.current;
        if (currentTick) {
          animationFrameRef.current = requestAnimationFrame(currentTick);
        }
      }
    },
    [isRunning, isScanned, onScanComplete]
  );

  // Update tickRef when tick changes
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const startTimer = useCallback(() => {
    if (isRunning || isScanned) return;
    setIsRunning(true);
    startTimeRef.current = performance.now();
    const currentTick = tickRef.current;
    if (currentTick) {
      animationFrameRef.current = requestAnimationFrame(currentTick);
    }
  }, [isRunning, isScanned]);

  const stopTimer = useCallback(() => {
    setIsRunning(false);
    cancelAnimationFrame(animationFrameRef.current);
  }, []);

  const handleTap = useCallback(
    (skip: number) => {
      startTimer();
      const now = performance.now();
      const newCombo = now - lastTapRef.current > 800 ? 0 : Math.min(comboTier + 1, 20);
      setComboTier(newCombo);
      lastTapRef.current = now;
      const nextSkip = newCombo <= 0 ? 1 : Math.floor(Math.pow(1.35, newCombo));
      setSecondsPerTap(nextSkip);
      setRemainingSeconds((prev) => Math.max(0, prev - nextSkip));
      if (nextSkip >= remainingSeconds) {
        stopTimer();
        onScanComplete?.();
      }
    },
    [comboTier, onScanComplete, remainingSeconds, startTimer, stopTimer]
  );

  const progress =
    SCAN_DURATION_SECONDS > 0
      ? ((SCAN_DURATION_SECONDS - remainingSeconds) / SCAN_DURATION_SECONDS) * 100
      : 0;
  const scanComplete = remainingSeconds <= 0 || isScanned;

  return (
    <div className="flex w-full flex-col gap-2">
      {!isScanned && !scanComplete && (
        <CadenceClickerButton
          label="Accelerate Scan"
          onTap={handleTap}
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
