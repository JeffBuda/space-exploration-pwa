import { ActionButton } from '@/components/elements/ActionButton';
import type { MapInteractionMode, StarNode } from '@/engine/mapTypes';

/** The telemetry sheet of the system tapped on the star map (read-only; the route stays locked). */
export function SystemInfoPeekCard({
  node,
  mode,
  onClose,
}: {
  node: StarNode;
  mode: MapInteractionMode;
  onClose: () => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover p-3.5 text-popover-foreground shadow-md xl:space-y-1 xl:rounded-md xl:p-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-label font-bold tracking-wider text-[hsl(var(--color-warning))] uppercase">
            System Telemetry {mode === 'info' ? '(Info Mode — Route Locked)' : ''}
          </div>
          <div className="text-base font-bold text-foreground">{node.name}</div>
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
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-label text-muted-foreground uppercase">Status</div>
          <div className="font-semibold text-foreground">
            {node.isDiscovered ? 'Discovered' : 'Uncharted'}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-label text-muted-foreground uppercase">Classification</div>
          <div
            className={`font-semibold ${node.safety === 'Safe' ? 'text-[hsl(var(--color-success))]' : 'text-[hsl(var(--color-danger))]'}`}
          >
            {node.safety}
          </div>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <div className="text-label text-muted-foreground uppercase">Spaceport</div>
          <div className="font-semibold text-primary">
            {node.hasSpaceport ? 'Active Port' : 'None'}
          </div>
        </div>
      </div>

      <div className="text-xs text-muted-foreground">
        <span>Spectral Resource Hints ({node.bodyCount} bodies): </span>
        <span className="font-mono text-[hsl(var(--color-success))]">
          {node.resourceHints.join(', ')}
        </span>
      </div>
    </div>
  );
}
