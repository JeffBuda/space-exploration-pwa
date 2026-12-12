import { formatDuration } from '@/lib/game';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { ScrollableList } from '@/components/ui/ScrollableList';

export function RouteItinerary({
  legs,
  anchorNode,
  onRemoveStopAtIndex,
}: {
  legs: RouteSummary['legs'];
  anchorNode: StarNode;
  onRemoveStopAtIndex: (idx: number) => void;
}) {
  if (legs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-label text-muted-foreground xl:rounded-md xl:px-2.5 xl:py-1.5">
        Tap a system connected to {anchorNode.name} on the map to start plotting. Each new hop
        continues from the end of the previous one.
      </div>
    );
  }
  return (
    <ScrollableList maxHeight="max-h-40 xl:max-h-24" className="space-y-1 pr-1 xl:space-y-0.5">
      {legs.map((leg) => (
        <div
          key={leg.toNodeId}
          className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs xl:rounded-md xl:px-2 xl:py-1 xl:hover:border-primary/40"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 font-mono text-label font-bold text-primary">
              {leg.legIndex + 1}
            </span>
            <span className="truncate font-semibold text-foreground">{leg.toNodeName}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-muted-foreground">
              {leg.distanceLY} LY · {leg.energyCost} EN · {formatDuration(leg.durationSeconds)}
            </span>
            <ActionButton
              variant="secondary"
              size="icon"
              aria-label={`Remove ${leg.toNodeName}`}
              onClick={() => onRemoveStopAtIndex(leg.legIndex)}
              className="shrink-0 font-bold hover:bg-destructive hover:text-destructive-foreground xl:min-h-8! xl:w-8! xl:min-w-8!"
            >
              ✕
            </ActionButton>
          </div>
        </div>
      ))}
    </ScrollableList>
  );
}
