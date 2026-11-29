import { useState, useCallback } from 'react';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Map, Package, BookOpen, FileText, Settings, Bug } from 'lucide-react';
import { NavTab } from './drawer/NavTab';
import { CargoTab } from './drawer/CargoTab';
import { CodexTab } from './drawer/CodexTab';
import { LogTab } from './drawer/LogTab';
import { GameTab } from './drawer/GameTab';
import { DebugTab } from './drawer/DebugTab';
import { cn } from '@/lib/utils';
import type { StarNode, RouteEdge, CargoSlot } from '@/engine/mapTypes';

const DRAWER_TABS = [
  { value: 'nav', label: 'Nav', icon: Map },
  { value: 'cargo', label: 'Cargo', icon: Package },
  { value: 'codex', label: 'Codex', icon: BookOpen },
  { value: 'log', label: 'Log', icon: FileText },
  { value: 'game', label: 'Game', icon: Settings },
  { value: 'debug', label: 'Debug', icon: Bug },
] as const;

export type DrawerTabId = (typeof DRAWER_TABS)[number]['value'];

interface DrawerTabTriggerProps {
  tab: (typeof DRAWER_TABS)[number];
  isActive: boolean;
  onClick: () => void;
}

function DrawerTabTrigger({ tab, isActive, onClick }: DrawerTabTriggerProps) {
  const Icon = tab.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-[44px] min-w-[44px] flex-col items-center gap-1 rounded-lg px-2 py-1.5 transition-colors',
        isActive ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:bg-muted/50'
      )}
      aria-label={tab.label}
    >
      <Icon className="h-5 w-5" />
      <span className="text-[10px] font-medium">{tab.label}</span>
    </button>
  );
}

function PeekBar({
  activeTab,
  onTabChange,
}: {
  activeTab: DrawerTabId;
  onTabChange: (tab: DrawerTabId) => void;
}) {
  return (
    <div className="mx-auto mt-3 flex items-center justify-center gap-1">
      <div className="h-1.5 w-20 rounded-full bg-muted" />
      <div className="flex gap-0.5 px-2">
        {DRAWER_TABS.map((tab) => (
          <DrawerTabTrigger
            key={tab.value}
            tab={tab}
            isActive={activeTab === tab.value}
            onClick={() => onTabChange(tab.value)}
          />
        ))}
      </div>
    </div>
  );
}

interface DrawerTabData {
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  activeRoute?: string[];
  cargoHold?: CargoSlot[];
  discoveredCount?: number;
  logEntries?: { timestamp: number; phase: string; message: string }[];
}

/** Render the panel content for a given drawer tab, driven by drawerData. */
function renderTabPanel(tab: DrawerTabId, data: DrawerTabData) {
  switch (tab) {
    case 'nav':
      return (
        <NavTab
          nodes={data.nodes}
          edges={data.edges}
          currentLocationId={data.currentLocationId}
          activeRoute={data.activeRoute}
        />
      );
    case 'cargo':
      return <CargoTab cargoHold={data.cargoHold} />;
    case 'codex':
      return <CodexTab discoveredCount={data.discoveredCount} />;
    case 'log':
      return <LogTab logEntries={data.logEntries} />;
    case 'game':
      return <GameTab />;
    case 'debug':
      return <DebugTab />;
    default:
      return null;
  }
}

interface PersistentBottomDrawerProps {
  defaultSnap?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  activeTab?: DrawerTabId;
  onActiveTabChange?: (tab: DrawerTabId) => void;
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  activeRoute?: string[];
  cargoHold?: CargoSlot[];
  discoveredCount?: number;
  logEntries?: { timestamp: number; phase: string; message: string }[];
}

/**
 * PersistentBottomDrawer — Vaul drawer with 6 persistent tabs.
 * Snap points: collapsed (0.15), mid (0.4), expanded (0.9).
 * Peek bar shows 6 tab triggers + drag handle.
 * Opening/expanding/collapsing never navigates away from the middle viewport.
 */
export function PersistentBottomDrawer({
  defaultSnap = 0.15,
  open,
  onOpenChange,
  activeTab = 'nav',
  onActiveTabChange,
  nodes,
  edges,
  currentLocationId,
  activeRoute,
  cargoHold,
  discoveredCount,
  logEntries,
}: PersistentBottomDrawerProps) {
  const [localActiveTab, setLocalActiveTab] = useState<DrawerTabId>(activeTab);
  const handleTabChange = useCallback(
    (tab: DrawerTabId) => {
      setLocalActiveTab(tab);
      onActiveTabChange?.(tab);
    },
    [onActiveTabChange]
  );
  const tabData: DrawerTabData = {
    nodes,
    edges,
    currentLocationId,
    activeRoute,
    cargoHold,
    discoveredCount,
    logEntries,
  };

  return (
    <Drawer
      snapPoints={[defaultSnap, 0.4, 0.9]}
      activeSnapPoint={open ? (defaultSnap === 0.15 ? 0.4 : defaultSnap) : defaultSnap}
      onOpenChange={onOpenChange}
    >
      <DrawerContent className="max-h-[90vh] overscroll-contain">
        <PeekBar activeTab={localActiveTab} onTabChange={handleTabChange} />
        <Tabs defaultValue={localActiveTab} onValueChange={handleTabChange} className="mt-2 flex-1">
          {DRAWER_TABS.map((tab) => (
            <TabsContent key={tab.value} value={tab.value} className="mt-2 flex-1 overflow-hidden">
              {renderTabPanel(tab.value, tabData)}
            </TabsContent>
          ))}
        </Tabs>
      </DrawerContent>
    </Drawer>
  );
}
