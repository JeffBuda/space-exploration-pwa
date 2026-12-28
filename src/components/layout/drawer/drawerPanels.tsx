import { noop } from '@/lib/noop';
import type { DrawerTabId } from '@/lib/featureFlags';
import { CargoTab } from './CargoTab';
import { ChatTab } from './ChatTab';
import { PyBotEditorErrorBoundary } from './PyBotEditorErrorBoundary';
import { PyBotTab } from './PyBotTab';
import { LazyDebugTab, LazyGameTab } from './LazyGamePanels';
import { LogTab } from './LogTab';
import { StarbotOptionsTab } from './StarbotOptionsTab';
import { FinancialsTab } from './FinancialsTab';
import { LoansTab } from './LoansTab';
import { NotesTab } from './NotesTab';
import { HackedBotsPanel } from './HackedBotsPanel';
import { ProbesTab } from '@/components/probes/ProbesTab';
import { renderAchievementsPanel, renderMissionsPanel } from './missionsPanels';
import type { BottomDrawerTabData } from './drawerTabData';

export type { BottomDrawerTabData } from './drawerTabData';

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
  cargo: (data) => (
    <CargoTab
      cargoHold={data.cargoHold}
      contracts={data.contracts}
      nameOf={data.systemNameOf}
      focus={data.contractFocus}
      probeSummary={data.probeSummary}
    />
  ),
  chat: (data) => <ChatTab {...data.chat} />,
  probes: (data) => (data.probes ? <ProbesTab {...data.probes} /> : null),
  pybot: (data) =>
    data.pybot ? (
      <PyBotEditorErrorBoundary label="AutoPylot Editor">
        <PyBotTab {...data.pybot} />
      </PyBotEditorErrorBoundary>
    ) : null,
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
  notes: (data) => (data.notes ? <NotesTab {...data.notes} /> : null),
  hackedBots: (data) => (data.hackedBots ? <HackedBotsPanel {...data.hackedBots} /> : null),
  game: (data) => renderGamePanel(data),
  starbotOptions: (data) => <StarbotOptionsTab voice={data.chat?.voiceOutput} />,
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
