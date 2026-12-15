import { resolveTabHelp, type ScreenHelpContent } from '@/lib/screenHelpContent';
import { shellTabFor } from '@/lib/shellTabs';
import type { BottomDrawerTab, DrawerState } from './BottomDrawer';

/**
 * Help for the expanded phone-drawer tab, or `undefined` when the drawer is
 * collapsed. The desktop deck is always-on chrome rather than an expanded
 * drawer, so it never overrides the screen guidance.
 */
function drawerTabHelp(
  deckShown: boolean,
  drawerState: DrawerState,
  activeTab: BottomDrawerTab
): ScreenHelpContent | undefined {
  if (deckShown || drawerState === 'collapsed') return undefined;
  return resolveTabHelp(shellTabFor(activeTab));
}

/** The stage is covered only by an open drawer — chromeless has none, so never covered. */
function isCovered(chromeless: boolean, drawerState: DrawerState): boolean {
  return !chromeless && drawerState !== 'collapsed';
}

export interface DrawerChromeFlags {
  readonly deckShown: boolean;
  readonly covered: boolean;
  readonly tabHelp: ScreenHelpContent | undefined;
}

/**
 * Drawer/deck visibility for one render: no deck mounts chromeless or with the drawer
 * hidden (so no desktop density scope either), a hidden drawer never covers the stage
 * and never overrides the screen help, whatever drawer state the shell still holds.
 */
export function resolveDrawerChrome(args: {
  isDeck: boolean;
  chromeless: boolean;
  hideDrawer: boolean;
  drawerState: DrawerState;
  activeTab: BottomDrawerTab;
}): DrawerChromeFlags {
  const deckShown = args.isDeck && !args.chromeless && !args.hideDrawer;
  return {
    deckShown,
    covered: args.hideDrawer ? false : isCovered(args.chromeless, args.drawerState),
    tabHelp: args.hideDrawer
      ? undefined
      : drawerTabHelp(deckShown, args.drawerState, args.activeTab),
  };
}
