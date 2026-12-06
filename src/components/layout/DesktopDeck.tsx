import { useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { HelpBar, type HelpBarAlert } from '@/components/elements/HelpBar';
import { cn } from '@/lib/utils';

interface FullScreenMapToggleProps {
  active: boolean;
  onToggle: () => void;
}

/** Header row above the map: it never overlays the map's own zoom/mode controls. */
function FullScreenMapToggle({ active, onToggle }: FullScreenMapToggleProps) {
  const Icon = active ? Minimize2 : Maximize2;
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-3 py-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Star Map
      </span>
      <ActionButton
        variant="outline"
        data-testid="map-fullscreen-toggle"
        aria-pressed={active}
        className="min-h-[44px] min-w-[44px] gap-2 px-3"
        onClick={onToggle}
      >
        <Icon className="h-4 w-4" />
        {active ? 'Split View' : 'Full-Screen Map'}
      </ActionButton>
    </div>
  );
}

export interface DesktopDeckProps {
  /** The star map + route planner. Mounted once; it stays mounted across full-screen toggles. */
  mapPane: React.ReactNode;
  /** Active gameplay screen. */
  children: React.ReactNode;
  helpText?: string;
  helpAlert?: HelpBarAlert;
  actionDock?: React.ReactNode;
  /** Docked tab console. */
  console: React.ReactNode;
}

/**
 * DesktopDeck — the ≥1280px two-column 4X command view: persistent map on the left
 * (~60%), active screen + pinned action dock + docked console on the right (~40%).
 */
export function DesktopDeck(props: DesktopDeckProps) {
  const { mapPane, children, helpText, helpAlert, actionDock, console } = props;
  const [mapFull, setMapFull] = useState(false);
  return (
    <div data-testid="desktop-deck" className="grid min-h-0 flex-1 grid-cols-12 overflow-hidden">
      <section
        data-testid="deck-map-pane"
        className={cn(
          'flex min-h-0 flex-col border-border',
          mapFull ? 'col-span-12' : 'col-span-7 border-r'
        )}
      >
        <FullScreenMapToggle active={mapFull} onToggle={() => setMapFull((v) => !v)} />
        <div className="min-h-0 flex-1">{mapPane}</div>
      </section>
      {mapFull ? null : (
        <aside
          data-testid="deck-command-pane"
          className="col-span-5 flex min-h-0 flex-col overflow-hidden"
        >
          <main
            data-testid="screen-main"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            {children}
          </main>
          <HelpBar text={helpText} alert={helpAlert} />
          {actionDock ? (
            <div
              data-testid="screen-action-dock"
              className="flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1 [&_button]:min-h-[48px]"
            >
              {actionDock}
            </div>
          ) : null}
          {console}
        </aside>
      )}
    </div>
  );
}
