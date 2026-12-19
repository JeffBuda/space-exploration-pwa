import type { DrawerTabId } from '@/lib/featureFlags';
import { shellTabFor } from '@/lib/shellTabs';
import { CargoTab } from './CargoTab';
import { renderDrawerPanel, renderNavPanel, type PanelRenderer } from './drawerPanels';
import { renderMissionsPanel, type MissionsPanelId } from './missionsPanels';
import type { BottomDrawerTabData } from './drawerTabData';
import { ShellPanelFrame, type ShellPanelContext } from './ShellPanelParts';

type SectionRenderer = PanelRenderer;

const missionsSection =
  (panel: MissionsPanelId): SectionRenderer =>
  (data) => <div className="p-2">{renderMissionsPanel(panel, data)}</div>;

/** The phone sub-tabs: Hold shows the cargo alone, and Nav shows one of its three parts. */
const SHELL_SECTIONS: Readonly<Record<DrawerTabId, SectionRenderer>> = {
  nav: (data, onCollapse) => renderNavPanel(data, onCollapse, 'map'),
  route: (data, onCollapse) => renderNavPanel(data, onCollapse, 'route'),
  probe: (data, onCollapse) => renderNavPanel(data, onCollapse, 'probe'),
  cargo: (data) => <CargoTab cargoHold={data.cargoHold} />,
  chat: (data, onCollapse) => renderDrawerPanel('chat', data, onCollapse),
  log: (data, onCollapse) => renderDrawerPanel('log', data, onCollapse),
  financials: (data, onCollapse) => renderDrawerPanel('financials', data, onCollapse),
  loans: (data, onCollapse) => renderDrawerPanel('loans', data, onCollapse),
  game: (data, onCollapse) => renderDrawerPanel('game', data, onCollapse),
  debug: (data, onCollapse) => renderDrawerPanel('debug', data, onCollapse),
  achievements: missionsSection('achievements'),
  next: missionsSection('next'),
  elements: missionsSection('elements'),
};

/**
 * The phone drawer's panels. Every phone tab shows its sub-tabs through one frame: Hold has
 * the cargo alone, Missions shows Milestones, Next and Elements, Comms shows StarBot, the Log
 * and Financials, Nav shows Map, Route and Probe, and Game shows Game beside the Developer panel.
 */
export function renderShellPanel(
  panel: DrawerTabId,
  data: BottomDrawerTabData,
  ctx: ShellPanelContext
) {
  return (
    <ShellPanelFrame tab={shellTabFor(panel)} panel={panel} ctx={ctx}>
      {SHELL_SECTIONS[panel](data, ctx.onCollapse)}
    </ShellPanelFrame>
  );
}
