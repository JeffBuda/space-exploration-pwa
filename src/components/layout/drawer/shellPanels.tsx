import type { DrawerTabId } from '@/lib/featureFlags';
import { CargoTab } from './CargoTab';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawerPanels';
import { CommsPanel, GamePanel, MissionsPanel, type ShellPanelContext } from './ShellPanelParts';

/**
 * The phone drawer's panels. Hold shows the cargo only, Missions adds the contracts to the Goals
 * and Codex, Comms puts StarBot, the Log and Financials behind a pill toggle, and Game puts the Developer
 * panel behind its own pill toggle. Other panels are unchanged.
 */
export function renderShellPanel(
  panel: DrawerTabId,
  data: BottomDrawerTabData,
  ctx: ShellPanelContext
) {
  switch (panel) {
    case 'cargo':
      return <CargoTab cargoHold={data.cargoHold} />;
    case 'achievements':
      return <MissionsPanel data={data} />;
    case 'chat':
    case 'log':
    case 'financials':
      return <CommsPanel panel={panel} data={data} ctx={ctx} />;
    case 'game':
    case 'debug':
      return <GamePanel panel={panel} data={data} ctx={ctx} />;
    case 'nav':
      return renderDrawerPanel(panel, data, ctx.onCollapse);
  }
}
