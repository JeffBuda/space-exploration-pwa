import { useCallback, useState } from 'react';

export interface CodexViewport {
  /** True once the table is zoomed until every cell is a full touch target. */
  zoomed: boolean;
  toggleZoom: () => void;
}

/** Zoom state of the Codex table: a glanceable minimap at rest, tappable cells when zoomed. */
export function useCodexViewport(): CodexViewport {
  const [zoomed, setZoomed] = useState(false);
  const toggleZoom = useCallback(() => {
    setZoomed((current) => !current);
  }, []);
  return { zoomed, toggleZoom };
}
