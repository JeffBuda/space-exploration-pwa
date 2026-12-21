import type { ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { MapInteractionMode, StarNode } from '@/engine/mapTypes';

export interface SystemInfoPeekCardProps {
  node: StarNode;
  mode: MapInteractionMode;
  /** The ship's own system: it is never a frontier, whatever the node flag says. */
  isCurrent?: boolean;
  onClose: () => void;
  /** The peek's actions (Scan System, Inspect system); at most one primary. */
  actions?: ReactNode;
}

function InfoTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/60 p-2">
      <div className="text-label text-muted-foreground uppercase">{label}</div>
      <div className="font-semibold text-foreground">{children}</div>
    </div>
  );
}

/** The telemetry peek of the system tapped on the star map; reading it never touches the route. */
export function SystemInfoPeekCard({
  node,
  mode,
  isCurrent = false,
  onClose,
  actions,
}: SystemInfoPeekCardProps) {
  const isFrontier = node.isFrontier && !isCurrent;
  return (
    <div
      data-testid="system-info-peek"
      className="space-y-2 rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3 text-popover-foreground shadow-md xl:space-y-1 xl:rounded-md xl:p-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-label font-bold tracking-wider text-[hsl(var(--color-warning))] uppercase">
            System Telemetry {mode === 'info' ? '(Inspect — Route Locked)' : ''}
          </div>
          <div className="flex items-center gap-2 text-base font-bold text-foreground">
            {node.name}
            {isFrontier ? (
              <StatusBadge tone="caution" compact>
                Frontier
              </StatusBadge>
            ) : null}
          </div>
        </div>
        <ActionButton
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close system telemetry"
          className="rounded-lg px-2 py-1 text-xs"
        >
          Close
        </ActionButton>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <InfoTile label="Status">{node.isDiscovered ? 'Discovered' : 'Uncharted'}</InfoTile>
        <InfoTile label="Classification">
          <span
            className={
              node.safety === 'Safe'
                ? 'text-[hsl(var(--color-success))]'
                : 'text-[hsl(var(--color-danger))]'
            }
          >
            {node.safety}
          </span>
        </InfoTile>
        <InfoTile label="Spaceport">
          <span className="text-primary">{node.hasSpaceport ? 'Active Port' : 'None'}</span>
        </InfoTile>
      </div>

      <div className="text-xs text-muted-foreground">
        <span>Spectral Resource Hints ({node.bodyCount} bodies): </span>
        <span className="font-mono text-[hsl(var(--color-success))]">
          {node.resourceHints.join(', ')}
        </span>
      </div>
      {actions ? (
        <div className="flex flex-col gap-1 [&_button]:min-h-[48px]">{actions}</div>
      ) : null}
    </div>
  );
}
