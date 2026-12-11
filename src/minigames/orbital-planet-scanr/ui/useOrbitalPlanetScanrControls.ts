import { useCallback, useEffect } from 'react';

export interface OrbitalPlanetScanrControls {
  readonly onScan: () => void;
}

const SCAN_KEYS: readonly string[] = ['Space', 'Enter'];

/** A target that already acts on Space or Enter itself, so the key must not scan twice. */
function handlesKeysItself(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a, input, select, textarea') !== null;
}

/**
 * The Scan button and the Space and Enter keys: each press is logged as one input for the next
 * step. A held key does not repeat, and a focused button scans through its own click.
 */
export function useOrbitalPlanetScanrControls(
  input: (raw: readonly number[]) => void,
  playing: boolean
): OrbitalPlanetScanrControls {
  const onScan = useCallback(() => {
    input([1]);
  }, [input]);
  useEffect(() => {
    if (!playing) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !SCAN_KEYS.includes(event.code) || handlesKeysItself(event.target))
        return;
      event.preventDefault();
      onScan();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [playing, onScan]);
  return { onScan };
}
