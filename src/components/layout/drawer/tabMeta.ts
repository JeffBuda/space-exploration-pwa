import type { ElementType } from 'react';
import { Bug, FileText, Map, MessageSquare, Package, Save, Trophy } from 'lucide-react';
import type { DrawerTabId } from '@/lib/featureFlags';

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
