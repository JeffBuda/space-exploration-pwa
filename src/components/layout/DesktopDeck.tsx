import { useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { HelpSlot, type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { COMMAND_PANE_MIN_PX } from '@/lib/desktopPrefs';
import { cn } from '@/lib/utils';
import { DesktopSettings } from './DesktopSettings';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { SplitDivider } from './SplitDivider';

interface MapHeaderProps {
  active: boolean;
  onToggle: () => void;
  desktop: DesktopPrefsApi;
}

/** Header row above the map: it never overlays the map's own zoom/mode controls. */
function MapHeader({ active, onToggle, desktop }: MapHeaderProps) {
  const Icon = active ? Minimize2 : Maximize2;
  return (
    <div className="desktop-pane-header flex shrink-0 items-center justify-between border-b border-border bg-card px-3 py-1">
      <span className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
        Star Map
      </span>
      <div className="flex items-center gap-1">
        <DesktopSettings
          prefs={desktop.prefs}
          onSplitPercentChange={desktop.setSplitPercent}
          onDensityChange={desktop.setDensity}
          onReset={desktop.reset}
        />
        <ActionButton
          variant="outline"
          data-testid="map-fullscreen-toggle"
          aria-pressed={active}
          className="gap-1.5 px-2.5"
          onClick={onToggle}
        >
          <Icon className="h-3.5 w-3.5" />
          {active ? 'Split View' : 'Full-Screen Map'}
        </ActionButton>
      </div>
    </div>
  );
}

interface CommandPaneProps extends HelpSlotProps {
  children: React.ReactNode;
  actionDock?: React.ReactNode;
  console: React.ReactNode;
}

/** Active screen + help + compact action dock + docked console. */
function CommandPane({ children, nextStrip, helpAlert, actionDock, console }: CommandPaneProps) {
  return (
    <div
      data-testid="deck-command-pane"
      style={{ minWidth: COMMAND_PANE_MIN_PX }}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <ScrollRegion
        data-testid="screen-main"
        data-ux-scroll-region="main"
        aria-label="Active screen"
        className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"
      >
        {children}
      </ScrollRegion>
      <HelpSlot nextStrip={nextStrip} helpAlert={helpAlert} />
      {actionDock ? (
        <div
          data-testid="screen-action-dock"
          className="desktop-action-dock flex shrink-0 flex-col gap-1 border-t border-border bg-card/95 p-2 pt-1"
        >
          {actionDock}
        </div>
      ) : null}
      {console}
    </div>
  );
}

export interface DesktopDeckProps extends Omit<CommandPaneProps, 'children'> {
  /** The star map + route planner. Mounted once; it stays mounted across full-screen toggles. */
  mapPane: React.ReactNode;
  children: React.ReactNode;
  /** Persisted split/density preferences (owned by the shell so the HUD can share the density). */
  desktop: DesktopPrefsApi;
}

/**
 * DesktopDeck — the ≥1280px two-column 4X command view: persistent map on the left
 * (drag-resizable, default ~58%), active screen + action dock + docked console on the right.
 */
export function DesktopDeck({ mapPane, desktop, ...command }: DesktopDeckProps) {
  const [mapFull, setMapFull] = useState(false);
  const deckRef = useRef<HTMLDivElement>(null);
  const { splitPercent } = desktop.prefs;
  return (
    <div ref={deckRef} data-testid="desktop-deck" className="flex min-h-0 flex-1 overflow-hidden">
      <section
        data-testid="deck-map-pane"
        style={mapFull ? undefined : { flexBasis: `${splitPercent}%` }}
        className={cn('flex min-h-0 min-w-0 flex-col', mapFull ? 'col-span-12 flex-1' : 'shrink-0')}
      >
        <MapHeader active={mapFull} onToggle={() => setMapFull((v) => !v)} desktop={desktop} />
        <div className="min-h-0 flex-1">{mapPane}</div>
      </section>
      {mapFull ? null : (
        <>
          <SplitDivider
            containerRef={deckRef}
            percent={splitPercent}
            onChange={desktop.setSplitPercent}
            onReset={desktop.reset}
          />
          <CommandPane {...command} />
        </>
      )}
    </div>
  );
}
