import { MapSelectionSheet } from '@/components/map/MapSelectionSheet';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { cn } from '@/lib/utils';

export interface DesktopMapOverlaysProps {
  /** The star under the pointer or keyboard focus: a read-only preview that never takes a click. */
  hovered: SelectionSheetView | null;
  /** The selection a click pinned; it stays until closed or another is picked. */
  pinned: SelectionSheetView | null;
  onClose: () => void;
}

/**
 * The desktop card at the bottom left of the Star Map: the hovered star as a preview, else the
 * selection. It floats over the map so a hover never resizes it, and it leaves the right edge to
 * the docked phase sheet.
 */
export function DesktopMapOverlays({ hovered, pinned, onClose }: DesktopMapOverlaysProps) {
  const shown = hovered ?? pinned;
  if (!shown) return null;
  const preview = hovered !== null;
  return (
    <div
      data-testid="map-inspector"
      data-preview={preview || undefined}
      className={cn(
        'absolute bottom-2 left-2 z-10 w-[min(26rem,calc(100%-1rem))]',
        preview && 'pointer-events-none'
      )}
    >
      <MapSelectionSheet view={shown} placement="card" onClose={preview ? undefined : onClose} />
    </div>
  );
}
