import { TabsTrigger } from '@/components/ui/tabs';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { ShellTabId } from '@/lib/shellTabs';
import { SHELL_TAB_ICONS, SHELL_TAB_LABELS } from './tabMeta';

export interface ShellTabTriggerProps {
  tab: ShellTabId;
  onPress: (tab: ShellTabId) => void;
  /** Count shown as a badge: ready deliveries on Missions, unread alerts on Comms. */
  badge?: number;
}

/** One of the five phone tab-bar tabs: stacked icon and a 12px label, at least 44px tall. */
export function ShellTabTrigger({ tab, onPress, badge = 0 }: ShellTabTriggerProps) {
  const Icon = SHELL_TAB_ICONS[tab];
  return (
    <TabsTrigger
      value={tab}
      aria-label={SHELL_TAB_LABELS[tab]}
      onClick={() => onPress(tab)}
      className="relative flex min-h-[44px] min-w-[44px] flex-1 flex-col items-center gap-1 rounded-sm px-1 py-1.5 text-label font-medium data-[state=active]:text-primary"
    >
      <Icon className="h-4 w-4" />
      {badge > 0 ? (
        <StatusBadge
          tone="danger"
          compact
          data-testid={`${tab}-badge`}
          aria-label={`${badge} ${tab === 'comms' ? 'unread alert' : 'ready'}${badge === 1 ? '' : 's'}`}
          className="absolute top-0.5 right-1 h-4 min-w-4 justify-center px-1 text-label"
        >
          {badge}
        </StatusBadge>
      ) : null}
      <span className="leading-none">{SHELL_TAB_LABELS[tab]}</span>
    </TabsTrigger>
  );
}
