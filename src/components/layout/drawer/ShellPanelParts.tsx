import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { ActionButton } from '@/components/elements/ActionButton';
import type { DrawerTabId } from '@/lib/featureFlags';
import {
  renderAchievementsPanel,
  renderDrawerPanel,
  type BottomDrawerTabData,
} from './drawerPanels';
import { StarBotName } from './StarBotName';

export interface ShellPanelContext {
  /** Switches the panel inside a shell tab (Logs ↔ StarBot on Comms). */
  onPanelChange: (panel: DrawerTabId) => void;
  onCollapse: () => void;
}

/** The open channel is primary; the other one is secondary. Logs is leftmost and opens first. */
function channelVariant(open: boolean): 'default' | 'secondary' {
  return open ? 'default' : 'secondary';
}

function CommsChannelButtons({
  panel,
  onPanelChange,
}: {
  panel: DrawerTabId;
  onPanelChange: (panel: DrawerTabId) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Comms channel"
      className="flex shrink-0 gap-2 border-b border-border p-2"
    >
      <ActionButton
        variant={channelVariant(panel === 'log')}
        className="flex-1"
        aria-pressed={panel === 'log'}
        onClick={() => onPanelChange('log')}
      >
        Logs
      </ActionButton>
      <ActionButton
        variant={channelVariant(panel === 'chat')}
        className="flex-1"
        aria-pressed={panel === 'chat'}
        onClick={() => onPanelChange('chat')}
      >
        <StarBotName />
      </ActionButton>
    </div>
  );
}

export function CommsPanel({
  panel,
  data,
  ctx,
}: {
  panel: DrawerTabId;
  data: BottomDrawerTabData;
  ctx: ShellPanelContext;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <CommsChannelButtons panel={panel} onPanelChange={ctx.onPanelChange} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {renderDrawerPanel(panel, data, ctx.onCollapse)}
      </div>
    </div>
  );
}

export function MissionsPanel({ data }: { data: BottomDrawerTabData }) {
  return (
    <div className="space-y-3 p-2">
      {data.contracts ? (
        <ActiveContractsPanel items={data.contracts} nameOf={data.systemNameOf ?? ((id) => id)} />
      ) : null}
      {renderAchievementsPanel(data)}
    </div>
  );
}
