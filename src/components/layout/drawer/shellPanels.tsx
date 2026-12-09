import type { DrawerTabId } from '@/lib/featureFlags';
import { CargoTab } from './CargoTab';
import { renderDrawerPanel, type BottomDrawerTabData } from './drawerPanels';
import { CommsPanel, MissionsPanel, type ShellPanelContext } from './ShellPanelParts';

/**
 * The phone drawer's panels. Hold shows the cargo only, Missions adds the contracts to the Goals
 * and Codex, and Comms puts the Log and StarBot behind two channel buttons, Logs first. Other
 * panels are unchanged.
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
      return <CommsPanel panel={panel} data={data} ctx={ctx} />;
    case 'nav':
    case 'game':
    case 'debug':
      return renderDrawerPanel(panel, data, ctx.onCollapse);
  }
}
