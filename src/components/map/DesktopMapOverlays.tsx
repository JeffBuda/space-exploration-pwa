import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { noop } from '@/lib/noop';
import { cn } from '@/lib/utils';
import { MapSelectionSheet } from './MapSelectionSheet';

export interface DesktopMapOverlaysProps {
  /** The star under the pointer or keyboard focus: a read-only preview that never takes a click. */
  preview: SelectionSheetView | null;
  /** What the last click picked; it stays until closed or something else is picked. */
  pinned: SelectionSheetView | null;
  onClose: () => void;
}

/**
 * The desktop card at the bottom left of the Star Map: the hovered star as a preview, else the
 * picked one. It floats over the map so a hover never resizes it, and it leaves the right edge to
 * the docked phase sheet.
 */
export function DesktopMapOverlays({ preview, pinned, onClose }: DesktopMapOverlaysProps) {
  const previewing = preview !== null && preview.id !== pinned?.id;
  const shown = previewing ? preview : pinned;
  if (!shown) return null;
  return (
    <div
      data-testid="map-inspector"
      data-preview={previewing || undefined}
      className={cn(
        'absolute bottom-2 left-2 z-10 w-[min(26rem,calc(100%-1rem))]',
        previewing && 'pointer-events-none'
      )}
    >
      <MapSelectionSheet view={shown} placement="card" onClose={previewing ? noop : onClose} />
    </div>
  );
}
