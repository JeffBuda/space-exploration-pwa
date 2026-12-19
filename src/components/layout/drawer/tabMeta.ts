import type { ElementType } from 'react';
import {
  Atom,
  Bug,
  CreditCard,
  FileText,
  ListChecks,
  Map,
  MessageSquare,
  Package,
  Radar,
  Rocket,
  Route,
  Save,
  Scale,
  Trophy,
} from 'lucide-react';
import type { DrawerTabId } from '@/lib/featureFlags';
import type { ShellTabId } from '@/lib/shellTabs';

/** Icon and label for each drawer tab, shared by the tab triggers and the drawer header. */
export const TAB_ICONS: Record<DrawerTabId, ElementType> = {
  nav: Map,
  route: Route,
  probe: Radar,
  cargo: Package,
  chat: MessageSquare,
  log: FileText,
  financials: Scale,
  loans: CreditCard,
  game: Save,
  achievements: Trophy,
  next: ListChecks,
  elements: Atom,
  debug: Bug,
};

export const TAB_LABELS: Record<DrawerTabId, string> = {
  nav: 'Nav',
  route: 'Route',
  probe: 'Probe',
  cargo: 'Cargo',
  chat: 'StarBot',
  log: 'Log',
  financials: 'Financials',
  loans: 'Loans',
  game: 'Game',
  achievements: 'Goals',
  next: 'Next',
  elements: 'Elements',
  debug: 'Debug',
};

/** Icon and label for each phone tab-bar tab (the desktop console keeps the drawer-tab labels). */
export const SHELL_TAB_ICONS: Record<ShellTabId, ElementType> = {
  game: Rocket,
  missions: Trophy,
  hold: Package,
  comms: MessageSquare,
  nav: Map,
};

export const SHELL_TAB_LABELS: Record<ShellTabId, string> = {
  game: 'Game',
  missions: 'Missions',
  hold: 'Hold',
  comms: 'Comms',
  nav: 'Nav',
};
