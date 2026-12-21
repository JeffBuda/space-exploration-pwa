import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { DrawerTabId } from '@/lib/featureFlags';
import { subTabsFor, type ShellTabId } from '@/lib/shellTabs';
import { SHELL_TAB_LABELS } from './tabMeta';

export interface ShellSubTabBarProps {
  tab: ShellTabId;
  /** The sub-tab showing now. */
  panel: DrawerTabId;
  /** Whether this build offers the Developer sub-tab on the Game tab. */
  showDeveloper?: boolean;
  /** Whether the PyBot sub-tab is enabled on the Comms tab. */
  showPyBot?: boolean;
  /** Soft keyboard up: the row is hidden so the text gets the height. */
  keyboardOpen?: boolean;
  onPanelChange: (panel: DrawerTabId) => void;
}

/**
 * The pill row that switches a phone tab's sub-tabs (Game | Developer, Map | Route | Probe, …).
 * It is hidden when the tab has only one sub-tab on offer.
 */
export function ShellSubTabBar({
  tab,
  panel,
  showDeveloper = false,
  showPyBot,
  keyboardOpen = false,
  onPanelChange,
}: ShellSubTabBarProps) {
  const subTabs = subTabsFor(tab, showDeveloper, showPyBot);
  if (keyboardOpen || subTabs.length < 2) return null;
  return (
    <InputControls.PillGroup
      ariaLabel={`${SHELL_TAB_LABELS[tab]} sections`}
      value={panel}
      options={subTabs.map((sub) => ({ value: sub.panel, label: sub.label }))}
      onChange={(next) => {
        const chosen = subTabs.find((sub) => sub.panel === next);
        if (chosen) onPanelChange(chosen.panel);
      }}
      className="shrink-0 border-b border-border p-2"
    />
  );
}
