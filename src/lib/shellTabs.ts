import type { DrawerTabId } from '@/lib/featureFlags';

/** The five tabs on the phone's tab bar. `here` is the collapsed drawer: the phase screen itself. */
export type ShellTabId = 'here' | 'map' | 'hold' | 'missions' | 'comms';

export const SHELL_TABS: readonly ShellTabId[] = ['here', 'map', 'hold', 'missions', 'comms'];

/** Which panels (drawer tab ids) each shell tab can show; the first is its default. */
const SHELL_PANELS: Readonly<Record<Exclude<ShellTabId, 'here'>, readonly DrawerTabId[]>> = {
  map: ['nav'],
  hold: ['cargo'],
  missions: ['achievements'],
  comms: ['chat', 'log'],
};

const PANEL_TABS = ['map', 'hold', 'missions', 'comms'] as const;

/** Game and Debug live in the HUD's `⋯` menu, not on the tab bar. */
export function shellTabFor(panel: DrawerTabId): ShellTabId {
  const found = PANEL_TABS.find((tab) => SHELL_PANELS[tab].includes(panel));
  return found ?? 'here';
}

/** The panel a shell tab opens: the current one when it already belongs to the tab. */
export function panelForShellTab(
  tab: Exclude<ShellTabId, 'here'>,
  current: DrawerTabId
): DrawerTabId {
  const panels = SHELL_PANELS[tab];
  return panels.includes(current) ? current : panels[0];
}

/** Shell tabs worth showing given the panels the shell offers (`here` always shows). */
export function visibleShellTabs(panels: readonly DrawerTabId[]): ShellTabId[] {
  return SHELL_TABS.filter((tab) => tab === 'here' || panels.some((p) => shellTabFor(p) === tab));
}

const DEFAULT_TABS: DrawerTabId[] = ['nav', 'cargo', 'chat', 'log', 'debug'];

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
