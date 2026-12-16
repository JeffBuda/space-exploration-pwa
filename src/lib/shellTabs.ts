import type { DrawerTabId } from '@/lib/featureFlags';

/** The five tabs on the phone's tab bar, in display order. */
export type ShellTabId = 'game' | 'missions' | 'hold' | 'comms' | 'nav';

export const SHELL_TABS: readonly ShellTabId[] = ['game', 'missions', 'hold', 'comms', 'nav'];

/** Which panels (drawer tab ids) each shell tab can show; the first is its default. */
const SHELL_PANELS: Readonly<Record<ShellTabId, readonly DrawerTabId[]>> = {
  game: ['game', 'debug'],
  missions: ['achievements'],
  hold: ['cargo'],
  comms: ['chat', 'log', 'financials'],
  nav: ['nav'],
};

const PANEL_TO_TAB: Readonly<Record<DrawerTabId, ShellTabId>> = {
  nav: 'nav',
  cargo: 'hold',
  chat: 'comms',
  log: 'comms',
  financials: 'comms',
  game: 'game',
  debug: 'game',
  achievements: 'missions',
};

/** The phone tab a panel belongs to. */
export function shellTabFor(panel: DrawerTabId): ShellTabId {
  return PANEL_TO_TAB[panel];
}

/** The panel a shell tab opens: the current one when it already belongs to the tab. */
export function panelForShellTab(tab: ShellTabId, current: DrawerTabId): DrawerTabId {
  const panels = SHELL_PANELS[tab];
  return panels.includes(current) ? current : panels[0];
}

/** Shell tabs worth showing given the panels the shell offers, in tab-bar order. */
export function visibleShellTabs(panels: readonly DrawerTabId[]): ShellTabId[] {
  return SHELL_TABS.filter((tab) => panels.some((p) => shellTabFor(p) === tab));
}

const DEFAULT_TABS: DrawerTabId[] = [
  'nav',
  'cargo',
  'chat',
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
