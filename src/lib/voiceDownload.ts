import { isRecord } from './records';

/** The share of the download a progress bar may show before the model reports itself ready. */
const MAX_FRACTION_BEFORE_READY = 0.99;

/**
 * Turns transformers.js progress events into one fraction of the whole download. Events arrive
 * per file, and a file's size is known only once its request starts, so the fraction is measured
 * against the known total and only ever grows. Events that are not byte progress return null.
 */
export function createDownloadMeter(totalBytes: number): (event: unknown) => number | null {
  const loadedByFile = new Map<string, number>();
  let best = 0;
  return (event) => {
    if (!isRecord(event) || event.status !== 'progress') return null;
    const { file, loaded } = event;
    if (typeof file !== 'string' || typeof loaded !== 'number') return null;
    loadedByFile.set(file, loaded);
    const sum = [...loadedByFile.values()].reduce((total, bytes) => total + bytes, 0);
    best = Math.max(best, Math.min(MAX_FRACTION_BEFORE_READY, sum / totalBytes));
    return best;
  };
}
