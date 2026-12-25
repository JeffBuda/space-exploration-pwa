import { type HelpSlotProps } from '@/components/layout/HelpSlot';
import type { DesktopPrefsApi } from '@/hooks/useDesktopPrefs';
import { faultedHackBotCount } from '@/lib/hackBotView';
import { deckPanelFor, resolveTabs } from '@/lib/shellTabs';
import type { BottomDrawerTabData } from './drawer/drawerTabData';
import { type BottomDrawerTab, type DrawerPanelRenderer, type DrawerState } from './BottomDrawer';
import { DesktopDeck } from './DesktopDeck';
import { SidePane } from './SidePane';
import { StageRail } from './StageRail';

/** The Log and StarBot are always on screen in the side pane, so the rail omits them. */
const SIDE_PANE_TABS: readonly BottomDrawerTab[] = ['log', 'chat'];

export interface DeckBodyProps extends HelpSlotProps {
  desktop: DesktopPrefsApi;
  children: React.ReactNode;
  actionDock?: React.ReactNode;
  renderPanel: DrawerPanelRenderer;
  /** What the panels show; the rail reads the hacked bots from it to count their faults. */
  drawerData?: BottomDrawerTabData;
  /** Panels the shell offers; the rail shows each one except the Log and StarBot. */
  tabs?: BottomDrawerTab[];
  activeTab: BottomDrawerTab;
  onTabChange: (tab: BottomDrawerTab) => void;
  /** Rail sheet state: `collapsed` is closed, `fullscreen` fills the stage, else partial height. */
  drawerState: DrawerState;
  onDrawerStateChange: (state: DrawerState) => void;
}

/**
 * DeckBody — wires the shell's tab/drawer state into the desktop deck: a rail whose sheet opens
 * over the stage at the saved height, and the side pane.
 */
export function DeckBody(props: DeckBodyProps) {
  const { desktop, renderPanel, drawerState, onDrawerStateChange } = props;
  const activeTab = deckPanelFor(props.activeTab);
  const railTabs = resolveTabs(props.tabs, true).filter((tab) => !SIDE_PANE_TABS.includes(tab));
  const open = drawerState !== 'collapsed' && railTabs.includes(activeTab);
  const handleTabPress = (tab: BottomDrawerTab) => {
    if (open && tab === activeTab) {
      onDrawerStateChange('collapsed');
      return;
    }
    props.onTabChange(tab);
    onDrawerStateChange('expanded');
  };
  return (
    <DesktopDeck
      desktop={desktop}
      nextStrip={props.nextStrip}
      helpAlert={props.helpAlert}
      actionDock={props.actionDock}
      side={<SidePane renderPanel={renderPanel} desktop={desktop} />}
      rail={
        <StageRail
          tabs={railTabs}
          botFaults={faultedHackBotCount(props.drawerData?.hackedBots?.bots ?? [])}
          activeTab={activeTab}
          open={open}
          onTabPress={handleTabPress}
          onClose={() => onDrawerStateChange('collapsed')}
          renderPanel={renderPanel}
          heightPx={desktop.prefs.drawerHeightPx}
          fill={drawerState === 'fullscreen'}
          onHeightChange={desktop.setDrawerHeight}
          onHeightReset={desktop.resetDrawerHeight}
        />
      }
    >
      {props.children}
    </DesktopDeck>
  );
}
