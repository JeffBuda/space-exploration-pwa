import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SoldieringCircuitMode } from '../types';
import { outcomeLine } from './circuitView';

/** The verdict once the route has ended; nothing while it is still open. */
export function RouteStatus({ mode }: { readonly mode: SoldieringCircuitMode }) {
  const line = outcomeLine(mode);
  if (line === null) return null;
  return (
    <p role="status">
      <StatusBadge tone={mode === 'LOCKED' ? 'success' : 'danger'}>{line}</StatusBadge>
    </p>
  );
}
