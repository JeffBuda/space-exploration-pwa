import { ActiveContractsPanel } from '@/components/contracts/ActiveContractsPanel';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { DrawerTabId } from '@/lib/featureFlags';
import {
  renderAchievementsPanel,
  renderDrawerPanel,
  type BottomDrawerTabData,
} from './drawerPanels';

export interface ShellPanelContext {
  /** Switches the panel inside a shell tab (StarBot ↔ Log ↔ Financials on Comms, Game ↔ Developer). */
  onPanelChange: (panel: DrawerTabId) => void;
  onCollapse: () => void;
  /** Soft keyboard up: the Comms channel toggle is not rendered, chat takes the height. */
  keyboardOpen?: boolean;
  /** Whether this build offers the Developer panel inside the Game tab. */
  showDeveloper?: boolean;
}

const COMMS_OPTIONS = [
  { value: 'chat', label: 'StarBot' },
  { value: 'log', label: 'Log' },
  { value: 'financials', label: 'Financials' },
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
            if (next === 'chat' || next === 'log' || next === 'financials') ctx.onPanelChange(next);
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

const GAME_OPTIONS = [
  { value: 'game', label: 'Game' },
  { value: 'debug', label: 'Developer' },
];

/** The Game tab: save tools, with the Developer panel behind a pill toggle when offered. */
export function GamePanel({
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
      {ctx.showDeveloper ? (
        <InputControls.PillGroup
          ariaLabel="Game tools"
          value={panel}
          options={GAME_OPTIONS}
          onChange={(next) => {
            if (next === 'game' || next === 'debug') ctx.onPanelChange(next);
          }}
          className="shrink-0 border-b border-border p-2"
        />
      ) : null}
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
