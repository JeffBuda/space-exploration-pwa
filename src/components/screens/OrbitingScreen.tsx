import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { Shield, ShieldAlert } from 'lucide-react';

export interface OrbitingScreenProps {
  bodyName: string;
  safety: 'safe' | 'unsafe';
  spectralHints: string[];
  onBackToSystem?: () => void;
  onApproachLanding?: () => void;
  onScanComplete?: () => void;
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

/**
 * OrbitingScreen — focused orbital view around a celestial body.
 * Scan -> Accelerate Scan cadence clicker reduces scan time to completion,
 * revealing Safe/Unsafe classification and minable elements.
 */
export function OrbitingScreen({
  bodyName = 'Earth',
  safety = 'safe',
  spectralHints = ['H', 'O', 'Fe', 'Si', 'Al'],
  onBackToSystem,
  onApproachLanding,
  onScanComplete,
}: OrbitingScreenProps) {
  const [scanSeconds, setScanSeconds] = useState(30);
  const [scanComplete, setScanComplete] = useState(false);

  const handleScanTap = (skip: number, tier: number) => {
    const effective = tier > 0 ? Math.floor(Math.pow(1.35, tier)) * (skip > 0 ? skip : 1) : skip;
    setScanSeconds((prev) => {
      const next = Math.max(0, prev - effective);
      if (next === 0) {
        setScanComplete(true);
        onScanComplete?.();
      }
      return next;
    });
  };

  const complete = scanSeconds <= 0;

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex items-center gap-2 text-center">
        <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
        <BodyClassification safety={safety} />
      </div>
      <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
        <p className="mb-2 text-xs font-medium text-secondary-foreground">Spectral Hints</p>
        <div className="flex flex-wrap gap-1">
          {spectralHints.map((s) => (
            <StatusBadge key={s} tone="secondary" compact>
              {s}
            </StatusBadge>
          ))}
        </div>
      </div>
      {complete && (
        <div className="w-full rounded-lg border border-success bg-success-bg p-3">
          <p className="text-xs font-medium text-success">Scan Complete — Resources Identified</p>
        </div>
      )}
      {complete ? (
        <ActionButton variant="default" className="w-full" onClick={onApproachLanding}>
          Approach / Prepare Landing
        </ActionButton>
      ) : (
        <CadenceClickerButton label="Accelerate Scan" onTap={handleScanTap} />
      )}
      <ActionButton variant="outline" className="w-full" onClick={onBackToSystem}>
        Back to System
      </ActionButton>
    </div>
  );
}
