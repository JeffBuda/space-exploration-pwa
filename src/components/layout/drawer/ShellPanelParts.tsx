import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { DrawerTabId } from '@/lib/featureFlags';
import {
  renderAchievementsPanel,
  renderDrawerPanel,
  type BottomDrawerTabData,
} from './drawerPanels';

export interface ShellPanelContext {
  /** Switches the panel inside a shell tab (StarBot ↔ Log on Comms). */
  onPanelChange: (panel: DrawerTabId) => void;
  onCollapse: () => void;
  /** Soft keyboard up: the StarBot/Log toggle is not rendered, chat takes the height. */
  keyboardOpen?: boolean;
}

const COMMS_OPTIONS = [
  { value: 'chat', label: 'StarBot' },
  { value: 'log', label: 'Log' },
];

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
      {ctx.keyboardOpen ? null : (
        <InputControls.PillGroup
          ariaLabel="Comms channel"
          value={panel}
          options={COMMS_OPTIONS}
          onChange={(next) => {
            if (next === 'chat' || next === 'log') ctx.onPanelChange(next);
          }}
          className="shrink-0 border-b border-border p-2"
        />
      )}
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
