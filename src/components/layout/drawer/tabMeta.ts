import type { ElementType } from 'react';
import {
  Atom,
  Bug,
  Code2,
  Bot,
  CreditCard,
  FileText,
  ListChecks,
  MessageSquare,
  Package,
  Radar,
  Rocket,
  Save,
  Scale,
  SlidersHorizontal,
  StickyNote,
  Trophy,
} from 'lucide-react';
import type { DrawerTabId } from '@/lib/featureFlags';
import type { ShellTabId } from '@/lib/shellTabs';

/** Icon and label for each drawer tab, shared by the tab triggers and the drawer header. */
export const TAB_ICONS: Record<DrawerTabId, ElementType> = {
  cargo: Package,
  chat: MessageSquare,
  probes: Radar,
  pybot: Code2,
  log: FileText,
  financials: Scale,
  loans: CreditCard,
  notes: StickyNote,
  hackedBots: Bot,
  game: Save,
  starbotOptions: SlidersHorizontal,
  achievements: Trophy,
  next: ListChecks,
  elements: Atom,
  debug: Bug,
};

export const TAB_LABELS: Record<DrawerTabId, string> = {
  cargo: 'Cargo',
  chat: 'StarBot',
  probes: 'Probes',
  pybot: 'PyBot',
  log: 'Log',
  financials: 'Financials',
  loans: 'Loans',
  notes: 'Notes',
  hackedBots: 'Hacked Bots',
  game: 'Game',
  starbotOptions: 'StarBot Options',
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
};

export const SHELL_TAB_LABELS: Record<ShellTabId, string> = {
  game: 'Game',
  missions: 'Missions',
  hold: 'Hold',
  comms: 'Comms',
};
