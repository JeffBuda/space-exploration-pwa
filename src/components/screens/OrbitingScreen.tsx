import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { CycleRing } from '@/components/elements/CycleRing';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { ArrowLeft } from 'lucide-react';

export interface OrbitingScreenProps {
  bodyName: string;
  /** Moons orbiting this body; the count is shown beside the name when non-zero. */
  moonCount: number;
  /** Whether the body has been scanned (minables revealed). */
  isScanned: boolean;
  /** Exact minable Periodic Table elements — only populated when isScanned. */
  minableElements: PeriodicElement[];
  /** Current scan progress (0-100). */
  scanProgress: number;
  /** Whether scan is complete. */
  scanComplete: boolean;
  /** Remaining seconds until scan completes. */
  scanRemainingSeconds: number;
  /** Why the last landing attempt on this body was lost, shown until the next descent. */
  landerNotice?: string;
}

function MoonCountBadge({ moonCount }: { moonCount: number }) {
  if (moonCount === 0) return null;
  return (
    <StatusBadge tone="neutral" compact>
      {moonCount} {moonCount === 1 ? 'moon' : 'moons'}
    </StatusBadge>
  );
}

function LanderNotice({ text }: { text: string }) {
  return (
    <div role="status" className="w-full rounded-lg border border-danger bg-danger-bg p-3">
      <p className="text-xs font-medium text-danger">{text}</p>
    </div>
  );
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
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {element.symbol}
        </StatusBadge>
        <span className="text-xs">{element.name}</span>
      </div>
      <div className="flex items-center gap-1">
        <StatusBadge tone="neutral" compact>
          {element.rarity}
        </StatusBadge>
        <StatusBadge tone="neutral" compact className="font-mono text-label">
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
  scanProgress,
  scanComplete,
  scanRemainingSeconds,
}: {
  scanProgress: number;
  scanComplete: boolean;
  scanRemainingSeconds: number;
}) {
  return (
    <>
      <CycleRing
        label="Scan"
        progress={scanProgress}
        remainingSeconds={scanComplete ? 0 : scanRemainingSeconds}
        caption={scanComplete ? 'scan complete' : 'left to scan'}
      />
      {scanComplete ? (
        <div className="w-full rounded-lg border border-success bg-success-bg p-3">
          <p className="text-xs font-medium text-success">Scan Complete — Resources Identified</p>
        </div>
      ) : null}
    </>
  );
}

/**
 * OrbitingScreen — focused orbital view around a celestial body: its name, moon count and
 * scan progress. Scan timer state lives in engine (updated by centralized TICK).
 * Cadence clicker dispatches TIME_SKIP_CLICK to accelerate scan.
 * Post-scan: minable elements revealed.
 * CTA buttons are rendered via the Screen's actionDock prop.
 */
export function OrbitingScreen({
  bodyName,
  moonCount,
  isScanned,
  minableElements,
  scanProgress,
  scanComplete,
  scanRemainingSeconds,
  landerNotice,
}: OrbitingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
        <MoonCountBadge moonCount={moonCount} />
      </div>

      {landerNotice ? <LanderNotice text={landerNotice} /> : null}

      {!isScanned ? (
        <PreScanPanel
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
  /** Fired when the player taps Land. */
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
 * - Land (post-scan)
 * - Back to System (always)
 */
export function OrbitingActionDock({
  isScanned,
  scanRemainingSeconds,
  scanComplete,
  onTimeSkip,
  onApproachLanding,
  onBackToSystem,
}: OrbitingActionDockProps) {
  const complete = scanComplete || scanRemainingSeconds <= 0 || isScanned;

  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to System
        </ActionButton>
      </DockBack>
      {!isScanned && !complete && onTimeSkip ? (
        <CadenceClickerButton
          label="Accelerate Scan"
          onTap={(_skip, tier) => onTimeSkip(tier)}
          className="min-h-[48px] w-full min-w-[44px]"
        />
      ) : null}
      {isScanned && onApproachLanding ? (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onApproachLanding}
        >
          Land
        </ActionButton>
      ) : null}
    </ActionDockGrid>
  );
}
