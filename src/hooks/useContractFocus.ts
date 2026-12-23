import { useState } from 'react';
import type { ContractFocus } from '@/lib/contractFocus';

/**
 * The contract picked to show on the map (UI-only). The pick is dropped as soon as no offered or
 * accepted contract goes to that system any more: delivered, expired, or the board closed.
 */
export function useContractFocus(destinations: readonly string[]): ContractFocus {
  const [picked, setPicked] = useState<string | null>(null);
  const stale = picked !== null && !destinations.includes(picked);
  if (stale) setPicked(null);
  return {
    destinationId: stale ? null : picked,
    onToggle: (destinationId) => setPicked((now) => (now === destinationId ? null : destinationId)),
  };
}
