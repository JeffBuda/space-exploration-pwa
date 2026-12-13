import { useState } from 'react';
import { preloadHudMenuPanels } from '@/components/layout/drawer/hudMenuPanelLoaders';
import { ChevronRight, MoreHorizontal, Rocket, Settings2 } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { MenuRow } from '@/components/elements/MenuRow';
import { ModalSheet } from '@/components/elements/ModalSheet';
import type { DrawerTabId } from '@/lib/featureFlags';

type MenuPanel = Extract<DrawerTabId, 'game' | 'debug'>;

const MENU_ITEMS: Record<MenuPanel, { label: string; subtitle: string; icon: React.ReactNode }> = {
  game: {
    label: 'Game',
    subtitle: 'Save data, guides and a fresh start',
    icon: <Rocket />,
  },
  debug: {
    label: 'Developer',
    subtitle: 'Session toggles, ship values and minigame tuning',
    icon: <Settings2 />,
  },
};

export interface HudMenuProps {
  /** Which of Game / Developer this build offers, in menu order. */
  panels: readonly MenuPanel[];
  /** `dismiss` closes the sheet; a panel calls it when its action leaves the menu. */
  renderPanel: (panel: MenuPanel, dismiss: () => void) => React.ReactNode;
}

function MenuChoices({
  panels,
  onPick,
}: {
  panels: readonly MenuPanel[];
  onPick: (p: MenuPanel) => void;
}) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-muted/30">
      {panels.map((panel) => (
        <MenuRow
          key={panel}
          icon={MENU_ITEMS[panel].icon}
          title={MENU_ITEMS[panel].label}
          subtitle={MENU_ITEMS[panel].subtitle}
          onClick={() => onPick(panel)}
        />
      ))}
    </div>
  );
}

/**
 * HudMenu — the `⋯` button in the phone HUD. It opens an iOS-style bottom sheet that leads to
 * Game (save, export, import, new run) and Developer (Debug), which no longer sit on the tab bar.
 */
export function HudMenu({ panels, renderPanel }: HudMenuProps) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<MenuPanel | null>(null);
  const close = (next: boolean) => {
    setOpen(next);
    if (!next) setPanel(null);
  };
  // Opening the sheet warms the lazy panels, so Developer is prompt even if the
  // idle warm-up has not run (or raced the service-worker precache) yet.
  const openSheet = () => {
    void preloadHudMenuPanels();
    setOpen(true);
  };
  return (
    <>
      <ActionButton
        variant="ghost"
        iconOnly
        aria-label="More options"
        className="-my-2 shrink-0 xl:hidden"
        onClick={openSheet}
      >
        <MoreHorizontal className="h-5 w-5" />
      </ActionButton>
      <ModalSheet
        open={open}
        onOpenChange={close}
        variant="sheet"
        footerActions={false}
        title={panel ? MENU_ITEMS[panel].label : 'More'}
        description={panel ? MENU_ITEMS[panel].subtitle : 'Game and developer tools'}
      >
        {panel ? (
          <>
            <ActionButton
              variant="ghost"
              size="sm"
              aria-label="Back"
              className="-ml-2 self-start text-primary"
              onClick={() => setPanel(null)}
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5 rotate-180" />
              More
            </ActionButton>
            {renderPanel(panel, () => {
              close(false);
            })}
          </>
        ) : (
          <MenuChoices panels={panels} onPick={setPanel} />
        )}
      </ModalSheet>
    </>
  );
}
