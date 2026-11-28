import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';

interface CodexProgressProps {
  discoveredCount: number;
  complete: boolean;
}

export function CodexProgress({ discoveredCount, complete }: CodexProgressProps) {
  const progress = (discoveredCount / 118) * 100;
  return (
    <div className="mt-3 rounded-lg border border-border/50 bg-background/20 p-2">
      <p className="mb-1 text-xs font-medium text-secondary-foreground">Discovery Codex</p>
      <ProgressMeter value={progress} label="Discovery Progress" showValue />
      <div className="flex items-baseline gap-1 text-xs text-secondary-foreground">
        <span>{discoveredCount}</span>
        <span className="text-muted-foreground">/ 118</span>
      </div>
      {complete && (
        <p className="mt-1 text-xs text-success">CODEX COMPLETE — ENDLESS PLAY MODE UNLOCKED</p>
      )}
    </div>
  );
}
