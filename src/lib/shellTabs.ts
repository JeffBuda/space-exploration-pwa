import type { DrawerTabId } from '@/lib/featureFlags';

/** The four tabs on the phone's tab bar, in display order. The Star Map is the screen itself, not a tab. */
export type ShellTabId = 'game' | 'missions' | 'hold' | 'comms';

export const SHELL_TABS: readonly ShellTabId[] = ['game', 'missions', 'hold', 'comms'];

/** One sub-tab of a phone tab: the drawer panel it shows and its pill label. */
export interface ShellSubTab {
  readonly panel: DrawerTabId;
  readonly label: string;
  /** Offered only by a build that shows the Developer panel. */
  readonly developerOnly?: boolean;
}

/** The sub-tabs of every phone tab, in pill order; the first is the tab's default panel. */
export const SHELL_SUBTABS: Readonly<Record<ShellTabId, readonly ShellSubTab[]>> = {
  game: [
    { panel: 'game', label: 'Game' },
    { panel: 'starbotOptions', label: 'StarBot Options' },
    { panel: 'debug', label: 'Developer', developerOnly: true },
  ],
  missions: [
    { panel: 'achievements', label: 'Milestones' },
    { panel: 'next', label: 'Next' },
    { panel: 'elements', label: 'Elements' },
  ],
  hold: [{ panel: 'cargo', label: 'Hold' }],
  comms: [
    { panel: 'chat', label: 'StarBot' },
    { panel: 'probes', label: 'Probes' },
    { panel: 'pybot', label: 'PyBot' },
    { panel: 'log', label: 'Log' },
    { panel: 'financials', label: 'Financials' },
    { panel: 'loans', label: 'Loans' },
    { panel: 'notes', label: 'Notes' },
    { panel: 'hackedBots', label: 'Hacked Bots' },
  ],
};

/** The phone tab each drawer panel belongs to; SHELL_SUBTABS must agree (see shellTabs.test). */
const PANEL_TO_TAB: Readonly<Record<DrawerTabId, ShellTabId>> = {
  cargo: 'hold',
  chat: 'comms',
  probes: 'comms',
  pybot: 'comms',
  log: 'comms',
  financials: 'comms',
  loans: 'comms',
  notes: 'comms',
  hackedBots: 'comms',
  game: 'game',
  starbotOptions: 'game',
  debug: 'game',
  achievements: 'missions',
  next: 'missions',
  elements: 'missions',
};

/** The phone tab a panel belongs to. */
export function shellTabFor(panel: DrawerTabId): ShellTabId {
  return PANEL_TO_TAB[panel];
}

/** The desktop rail's one Goals panel stands in for the phone's Milestones, Next and Elements sub-tabs. */
export function deckPanelFor(panel: DrawerTabId): DrawerTabId {
  return shellTabFor(panel) === 'missions' ? 'achievements' : panel;
}

/** The sub-tabs a phone tab shows; Developer appears only when enabled. */
export function subTabsFor(tab: ShellTabId, showDeveloper: boolean): readonly ShellSubTab[] {
  return SHELL_SUBTABS[tab].filter((sub) => showDeveloper || sub.developerOnly !== true);
}

/** The panel a shell tab opens: the current one when it already belongs to the tab. */
export function panelForShellTab(tab: ShellTabId, current: DrawerTabId): DrawerTabId {
  const panels = SHELL_SUBTABS[tab].map((sub) => sub.panel);
  return panels.includes(current) ? current : panels[0];
}

/** Shell tabs worth showing given the panels the shell offers, in tab-bar order. */
export function visibleShellTabs(panels: readonly DrawerTabId[]): ShellTabId[] {
  return SHELL_TABS.filter((tab) => panels.some((p) => shellTabFor(p) === tab));
}

const DEFAULT_TABS: DrawerTabId[] = [
  'cargo',
  'chat',
  'probes',
  'log',
  'financials',
  'game',
  'achievements',
  'debug',
];

/** Return the ordered tab list, keeping 'debug' last when it is enabled. */
export function resolveTabs(tabs: DrawerTabId[] | undefined, debugEnabled: boolean): DrawerTabId[] {
  const list = (tabs?.length ? tabs : DEFAULT_TABS).filter(
    (tab) => tab !== 'debug' || debugEnabled
  );
  if (debugEnabled && list.includes('debug') && list[list.length - 1] !== 'debug') {
    list.splice(list.indexOf('debug'), 1);
    list.push('debug');
  }
  return list;
}
