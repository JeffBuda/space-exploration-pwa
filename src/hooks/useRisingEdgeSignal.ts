import { useEffect, useRef, useState } from 'react';

/**
 * Counts false-to-true transitions of `active` (starting at 0, so an initially
 * active value does not count as an edge). Consumers use the count as a
 * "this just happened" signal — e.g. focusing a fallback field the moment a
 * blocking speech error lands, without re-focusing on later re-renders.
 */
export function useRisingEdgeSignal(active: boolean): number {
  const [signal, setSignal] = useState(0);
  const wasActiveRef = useRef(active);
  useEffect(() => {
    if (active && !wasActiveRef.current) setSignal((count) => count + 1);
    wasActiveRef.current = active;
  }, [active]);
  return signal;
}
