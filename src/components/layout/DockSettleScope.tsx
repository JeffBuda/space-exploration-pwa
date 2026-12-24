import type { ReactNode } from 'react';
import { DockSettleContext, useDockSettleGate } from '@/hooks/useDockSettleGate';

/** Wraps one action dock so its CTAs share a settle gate: a clicker tap locks the CTAs after it. */
export function DockSettleScope({ children }: { children: ReactNode }) {
  const settle = useDockSettleGate();
  return <DockSettleContext.Provider value={settle}>{children}</DockSettleContext.Provider>;
}
