import { useRef, type ReactNode } from 'react';
import { noop } from '@/lib/noop';
import type { DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { COMMAND_MAIN_MIN_PX, drawerMaxForPane } from '@/lib/desktopPrefs';
import { type DrawerPanelRenderer } from './BottomDrawer';
import { DesktopSettings } from './DesktopSettings';
import { DrawerGripper } from './DrawerGripper';

function PaneHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="desktop-pane-header flex shrink-0 items-center justify-between border-b border-border bg-card px-3 py-1">
      <h2 className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </div>
  );
}

export interface SidePaneProps {
  /** Renders the `log` and `chat` panels, the same renderer the rail uses. */
  renderPanel: DrawerPanelRenderer;
  desktop: DesktopPrefsApi;
}

/**
 * SidePane — the always-visible far-right column of the desktop deck: Log on top, StarBot
 * below it. A gripper between them sets the StarBot height; the settings gear sits in the Log header.
 */
export function SidePane({ renderPanel, desktop }: SidePaneProps) {
  const rootRef = useRef<HTMLElement>(null);
  const { prefs } = desktop;
  const getMaxPx = () => {
    const measured = rootRef.current?.clientHeight ?? 0;
    return drawerMaxForPane(measured > 0 ? measured : Infinity);
  };
  return (
    <section
      ref={rootRef}
      data-testid="deck-side-pane"
      aria-label="Log and StarBot"
      className="flex min-h-0 min-w-80 flex-1 basis-0 flex-col overflow-hidden bg-card"
    >
      <section aria-label="Log" data-testid="side-log" className="flex min-h-0 flex-1 flex-col">
        <PaneHeader title="Log">
          <DesktopSettings
            prefs={prefs}
            onSplitPercentChange={desktop.setSplitPercent}
            onDensityChange={desktop.setDensity}
            onReset={desktop.reset}
          />
        </PaneHeader>
        <div className="scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {renderPanel('log', noop)}
        </div>
      </section>
      <DrawerGripper
        label="Resize StarBot height"
        heightPx={prefs.starbotHeightPx}
        getMaxPx={getMaxPx}
        onChange={desktop.setStarbotHeight}
        onReset={desktop.resetStarbotHeight}
      />
      <section
        aria-label="StarBot"
        data-testid="side-starbot"
        style={{
          height: prefs.starbotHeightPx,
          maxHeight: `calc(100% - ${COMMAND_MAIN_MIN_PX}px)`,
        }}
        className="flex shrink-0 flex-col border-t border-border"
      >
        <PaneHeader title="StarBot" />
        <div className="scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {renderPanel('chat', noop)}
        </div>
      </section>
    </section>
  );
}
