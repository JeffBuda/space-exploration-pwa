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
  /** Soft keyboard up: the row is hidden so the text gets the height. */
  keyboardOpen?: boolean;
  /** A count shown after a sub-tab's label, such as the Hacked Bots that have stopped on a fault. */
  badges?: Readonly<Partial<Record<DrawerTabId, number>>>;
  onPanelChange: (panel: DrawerTabId) => void;
}

function labelWithBadge(label: string, count: number | undefined): string {
  return count !== undefined && count > 0 ? `${label} (${String(count)})` : label;
}

/**
 * The pill row that switches a phone tab's sub-tabs (Game | Developer, Map | Route | Probe, …).
 * It is hidden when the tab has only one sub-tab on offer.
 */
export function ShellSubTabBar({
  tab,
  panel,
  showDeveloper = false,
  keyboardOpen = false,
  badges = {},
  onPanelChange,
}: ShellSubTabBarProps) {
  const subTabs = subTabsFor(tab, showDeveloper);
  if (keyboardOpen || subTabs.length < 2) return null;
  return (
    <InputControls.PillGroup
      ariaLabel={`${SHELL_TAB_LABELS[tab]} sections`}
      value={panel}
      options={subTabs.map((sub) => ({
        value: sub.panel,
        label: labelWithBadge(sub.label, badges[sub.panel]),
      }))}
      onChange={(next) => {
        const chosen = subTabs.find((sub) => sub.panel === next);
        if (chosen) onPanelChange(chosen.panel);
      }}
      className="shrink-0 border-b border-border p-2"
    />
  );
}
