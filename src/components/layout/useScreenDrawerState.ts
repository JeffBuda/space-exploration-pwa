import { useState } from 'react';
import type { BottomDrawerTab, DrawerState } from './BottomDrawer';

/** The drawer props a screen may control; any it leaves out are held by the hook. */
interface ScreenDrawerControl {
  defaultDrawerState?: DrawerState;
  drawerState?: DrawerState;
  onDrawerStateChange?: (state: DrawerState) => void;
  activeTab?: BottomDrawerTab;
  onActiveTabChange?: (tab: BottomDrawerTab) => void;
}

/** Drawer sheet state and active tab: the caller's controlled values when given, else held here. */
export function useScreenDrawerState(control: ScreenDrawerControl) {
  const [internalDrawerState, setInternalDrawerState] = useState<DrawerState>(
    control.defaultDrawerState ?? 'collapsed'
  );
  const [internalTab, setInternalTab] = useState<BottomDrawerTab>('cargo');
  const handleDrawerStateChange = (next: DrawerState) => {
    setInternalDrawerState(next);
    control.onDrawerStateChange?.(next);
  };
  const handleTabChange = (next: BottomDrawerTab) => {
    setInternalTab(next);
    control.onActiveTabChange?.(next);
  };
  return {
    drawerState: control.drawerState ?? internalDrawerState,
    activeTab: control.activeTab ?? internalTab,
    handleDrawerStateChange,
    handleTabChange,
  };
}
