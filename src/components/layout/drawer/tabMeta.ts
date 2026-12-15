import type { ElementType } from 'react';
import { Bug, FileText, Map, MessageSquare, Package, Rocket, Save, Trophy } from 'lucide-react';
import type { DrawerTabId } from '@/lib/featureFlags';
import type { ShellTabId } from '@/lib/shellTabs';

/** Icon and label for each drawer tab, shared by the tab triggers and the drawer header. */
export const TAB_ICONS: Record<DrawerTabId, ElementType> = {
  nav: Map,
  cargo: Package,
  chat: MessageSquare,
  log: FileText,
  game: Save,
  achievements: Trophy,
  debug: Bug,
};

export const TAB_LABELS: Record<DrawerTabId, string> = {
  nav: 'Nav',
  cargo: 'Cargo',
  chat: 'StarBot',
  log: 'Log',
  game: 'Game',
  achievements: 'Goals',
  debug: 'Debug',
};

/** Icon and label for each phone tab-bar tab (the desktop console keeps the drawer-tab labels). */
export const SHELL_TAB_ICONS: Record<ShellTabId, ElementType> = {
  map: Map,
  hold: Package,
  missions: Trophy,
  comms: MessageSquare,
  game: Rocket,
};

export const SHELL_TAB_LABELS: Record<ShellTabId, string> = {
  map: 'Map',
  hold: 'Hold',
  missions: 'Missions',
  comms: 'Comms',
  game: 'Game',
};
