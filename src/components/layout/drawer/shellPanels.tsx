import type { DrawerTabId } from '@/lib/featureFlags';
import { faultedHackBotCount } from '@/lib/hackBotView';
import { shellTabFor } from '@/lib/shellTabs';
import { CargoTab } from './CargoTab';
import { renderDrawerPanel, type PanelRenderer } from './drawerPanels';
import { renderMissionsPanel, type MissionsPanelId } from './missionsPanels';
import type { BottomDrawerTabData } from './drawerTabData';
import { ShellPanelFrame, type ShellPanelContext } from './ShellPanelParts';

type SectionRenderer = PanelRenderer;

const missionsSection =
  (panel: MissionsPanelId): SectionRenderer =>
  (data) => <div className="p-2">{renderMissionsPanel(panel, data)}</div>;

/** The phone sub-tabs: Hold shows the cargo and a probe line; every other panel is the drawer's own. */
const SHELL_SECTIONS: Readonly<Record<DrawerTabId, SectionRenderer>> = {
  cargo: (data) => (
    <div className="p-2">
      <CargoTab cargoHold={data.cargoHold} probeSummary={data.probeSummary} />
    </div>
  ),
  chat: (data, onCollapse) => renderDrawerPanel('chat', data, onCollapse),
  probes: (data, onCollapse) => renderDrawerPanel('probes', data, onCollapse),
  pybot: (data, onCollapse) => renderDrawerPanel('pybot', data, onCollapse),
  log: (data, onCollapse) => renderDrawerPanel('log', data, onCollapse),
  financials: (data, onCollapse) => renderDrawerPanel('financials', data, onCollapse),
  loans: (data, onCollapse) => renderDrawerPanel('loans', data, onCollapse),
  notes: (data, onCollapse) => renderDrawerPanel('notes', data, onCollapse),
  hackedBots: (data, onCollapse) => renderDrawerPanel('hackedBots', data, onCollapse),
  game: (data, onCollapse) => renderDrawerPanel('game', data, onCollapse),
  starbotOptions: (data, onCollapse) => renderDrawerPanel('starbotOptions', data, onCollapse),
  debug: (data, onCollapse) => renderDrawerPanel('debug', data, onCollapse),
  achievements: missionsSection('achievements'),
  next: missionsSection('next'),
  elements: missionsSection('elements'),
};

/**
 * The phone drawer's panels. Every phone tab shows its sub-tabs through one frame: Hold has
 * the cargo and the probes, Missions shows Milestones, Next and Elements, Comms shows StarBot, the Log
 * and Financials, and Game shows Game beside the Developer panel.
 */
export function renderShellPanel(
  panel: DrawerTabId,
  data: BottomDrawerTabData,
  ctx: ShellPanelContext
) {
  return (
    <ShellPanelFrame
      tab={shellTabFor(panel)}
      panel={panel}
      ctx={ctx}
      badges={{
        hackedBots: faultedHackBotCount(data.hackedBots?.bots ?? []),
        probes: data.probes?.rows.active.length ?? 0,
      }}
    >
      {SHELL_SECTIONS[panel](data, ctx.onCollapse)}
    </ShellPanelFrame>
  );
}
