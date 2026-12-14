import { lookup } from '@/lib/records';
import { TabsTrigger } from '@/components/ui/tabs';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { TAB_ICONS, TAB_LABELS } from './tabMeta';
import { cn } from '@/lib/utils';
import { FEATURE_REGISTRY, type DrawerTabId } from '@/lib/featureFlags';

function UnreadBadge({ count }: { count: number }) {
  return (
    <StatusBadge
      tone="danger"
      compact
      data-testid="log-unread-badge"
      aria-label={`${count} unread alert${count === 1 ? '' : 's'}`}
      className="absolute top-0.5 right-1 h-4 min-w-4 justify-center px-1 text-label"
    >
      {count}
    </StatusBadge>
  );
}

/** Desktop console tab: a short icon + label pill instead of the 44px stacked mobile tab. */
const COMPACT_TAB_CLASS = 'h-7 min-h-0 min-w-0 flex-none flex-row gap-1.5 px-2.5 py-0 text-xs';

export function DrawerTabTrigger({
  tab,
  onPress,
  unread = 0,
  compact = false,
}: {
  tab: DrawerTabId;
  onPress: (tab: DrawerTabId) => void;
  unread?: number;
  /** Sleek single-line tab for the desktop docked console. @default false */
  compact?: boolean;
}) {
  const Icon = TAB_ICONS[tab];
  const isWipTab = lookup(FEATURE_REGISTRY.drawerTabs, tab)?.readiness === 'wip';
  return (
    <TabsTrigger
      value={tab}
      aria-label={TAB_LABELS[tab]}
      onClick={() => onPress(tab)}
      className={cn(
        'relative flex min-h-[44px] flex-1 flex-col items-center gap-1 rounded-sm px-1 py-1.5 text-label font-medium data-[state=active]:text-primary',
        // Seven 44px floors + gaps exceed a 320px viewport; below 360px the triggers share the row equally instead.
        compact ? COMPACT_TAB_CLASS : 'min-w-0 min-[360px]:min-w-[44px]'
      )}
    >
      <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      {unread > 0 ? <UnreadBadge count={unread} /> : null}
      <span className="leading-none">{TAB_LABELS[tab]}</span>
      {isWipTab ? (
        <StatusBadge tone="caution" compact data-testid="wip-badge">
          WIP
        </StatusBadge>
      ) : null}
    </TabsTrigger>
  );
}
