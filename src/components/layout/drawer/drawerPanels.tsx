import { noop } from '@/lib/noop';
import type { DrawerTabId } from '@/lib/featureFlags';
import { NavTab } from './NavTab';
import type { NavSection } from './navTabModel';
import { CargoTab } from './CargoTab';
import { ChatTab } from './ChatTab';
import { LazyDebugTab, LazyGameTab } from './LazyGamePanels';
import { LogTab } from './LogTab';
import { FinancialsTab } from './FinancialsTab';
import { LoansTab } from './LoansTab';
import { renderAchievementsPanel, renderMissionsPanel } from './missionsPanels';
import type { BottomDrawerTabData } from './drawerTabData';

export type { BottomDrawerTabData } from './drawerTabData';

/** The Nav tab, or the part of it a phone sub-tab shows (Map, Route or Probe). */
export function renderNavPanel(
  data: BottomDrawerTabData,
  onCollapse: () => void,
  section: NavSection
) {
  return (
    <NavTab
      section={section}
      nodes={data.nodes}
      edges={data.edges}
      piratedEdgeIds={data.piratedEdgeIds}
      nodeTags={data.nodeTags}
      mapDetail={data.mapDetail}
      routeSheet={data.routeSheet}
      currentLocationId={data.currentLocationId}
      routeAnchorId={data.routeAnchorId}
      activeRoute={data.activeRoute}
      currentEnergy={data.currentEnergy}
      maxEnergy={data.maxEnergy}
      summary={data.summary}
      routeError={data.routeError}
      onEditModeNodeTap={data.onEditModeNodeTap}
      onClearRoute={data.onClearRoute}
      onSaveCourse={data.onSaveCourse}
      warpAvailable={data.warpAvailable}
      onRemoveStopAtIndex={data.onRemoveStopAtIndex}
      onEngageWarp={() => {
        data.onEngageWarp?.();
        // Engage warp hands the screen back: close the drawer so the transit is visible.
        onCollapse();
      }}
      isCurrentSystemScanned={data.isCurrentSystemScanned}
      onScanSystem={data.onScanSystem}
      probeLaunch={data.probeLaunch}
      probeMarkers={data.probeMarkers}
      activeTransit={data.activeTransit}
      autobot={data.autobot?.view}
      onAutobotAction={data.autobot?.onAction}
    />
  );
}

function renderGamePanel(data: BottomDrawerTabData) {
  return <LazyGameTab {...(data.game ?? {})} showWipFeatures={data.showWipFeatures ?? false} />;
}

/** A practice run leaves the Game tab, so the game it starts is not hidden behind the Developer panel. */
function minigameDebugLeavingMenu(
  debug: BottomDrawerTabData['minigameDebug'],
  onCollapse: () => void
): BottomDrawerTabData['minigameDebug'] {
  if (debug === undefined) return undefined;
  return {
    ...debug,
    onStart: (kind) => {
      debug.onStart(kind);
      onCollapse();
    },
  };
}

function renderDebugPanel(data: BottomDrawerTabData, onCollapse: () => void) {
  return (
    <LazyDebugTab
      showWipFeatures={data.showWipFeatures ?? false}
      onToggleShowWipFeatures={data.onToggleShowWipFeatures ?? noop}
      credits={data.credits ?? 0}
      onSetCredits={data.onSetCredits ?? noop}
      energy={data.energy ?? 0}
      maxEnergy={data.maxEnergy ?? 100}
      onSetEnergy={data.onSetEnergy ?? noop}
      bankruptcyCreditLimit={data.bankruptcyCreditLimit}
      onSetBankruptcyCreditLimit={data.onSetBankruptcyCreditLimit ?? noop}
      minigameDebug={minigameDebugLeavingMenu(data.minigameDebug, onCollapse)}
    />
  );
}

/** One drawer panel's content, given the tab's data and the drawer's collapse handler. */
export type PanelRenderer = (data: BottomDrawerTabData, onCollapse: () => void) => React.ReactNode;

const PANEL_RENDERERS: Readonly<Record<DrawerTabId, PanelRenderer>> = {
  nav: (data, onCollapse) => renderNavPanel(data, onCollapse, 'all'),
  route: (data, onCollapse) => renderNavPanel(data, onCollapse, 'route'),
  probe: (data, onCollapse) => renderNavPanel(data, onCollapse, 'probe'),
  cargo: (data) => (
    <CargoTab cargoHold={data.cargoHold} contracts={data.contracts} nameOf={data.systemNameOf} />
  ),
  chat: (data) => <ChatTab {...data.chat} />,
  log: (data) => (
    <LogTab
      logEntries={data.logEntries}
      contractAlerts={data.contractAlerts}
      onDismissContractAlert={data.onDismissContractAlert}
      financialLedger={data.financialLedger}
      financialAlerts={data.financialAlerts}
      onDismissFinancialAlert={data.onDismissFinancialAlert}
    />
  ),
  financials: (data) => <FinancialsTab view={data.financials} />,
  loans: (data) =>
    data.loans ? (
      <LoansTab loans={data.loans.loans} onPayoffLoan={data.loans.onPayoffLoan} />
    ) : null,
  game: (data) => renderGamePanel(data),
  achievements: (data) => renderAchievementsPanel(data),
  next: (data) => renderMissionsPanel('next', data),
  elements: (data) => renderMissionsPanel('elements', data),
  debug: (data, onCollapse) => renderDebugPanel(data, onCollapse),
};

/** The content of a bottom-drawer panel, shared by the phone sub-tabs and the desktop deck. */
export function renderDrawerPanel(
  tab: DrawerTabId,
  data: BottomDrawerTabData,
  onCollapse: () => void
) {
  return PANEL_RENDERERS[tab](data, onCollapse);
}
