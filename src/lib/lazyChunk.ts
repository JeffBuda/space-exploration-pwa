import { lazy, type ComponentType } from 'react';

/**
 * A memoized loader for a lazily fetched code chunk, with retry.
 *
 * A chunk fetch can fail transiently on a fresh device (service worker still
 * installing its precache, a flaky connection) or permanently against a stale
 * precache hash. Either way the failure must not be cached for the session:
 * `load()` retries a few times, and after the last attempt the cache is
 * cleared so the next mount — or an explicit `reset()` from a Retry button —
 * tries again from scratch.
 */
export interface ChunkLoader<T> {
  /** Loads the chunk, sharing one in-flight/successful promise; retries transient failures. */
  load: () => Promise<T>;
  /** Starts loading now and swallows the outcome; failures stay retryable. */
  preload: () => Promise<void>;
  /** Drops any cached outcome so the next `load()` fetches again. */
  reset: () => void;
}

export interface ChunkLoaderOptions {
  /** Total attempts per `load()` (default 3). */
  readonly attempts?: number;
}

const noopResolve = (): void => undefined;

export function chunkLoader<T>(
  loadChunk: () => Promise<T>,
  options: ChunkLoaderOptions = {}
): ChunkLoader<T> {
  const attempts = Math.max(1, options.attempts ?? 3);
  let cached: Promise<T> | null = null;

  const loadWithRetry = async (): Promise<T> => {
    let lastError: unknown = new Error('chunk load failed');
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        return await loadChunk();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  };

  const load = (): Promise<T> => {
    cached ??= loadWithRetry().catch((error: unknown) => {
      cached = null;
      throw error;
    });
    return cached;
  };

  return {
    load,
    preload: () => load().then(noopResolve, noopResolve),
    reset: () => {
      cached = null;
    },
  };
}

/**
 * Builds a React.lazy component fed by a memoized chunk loader. Create it in
 * an event handler (Retry) or a state initializer — never during render — and
 * recreate it to retry: React.lazy caches a rejected load for its lifetime,
 * so a fresh component after `loader.reset()` is what makes Retry fetch again
 * instead of throwing the same rejection forever.
 */
export function lazyFromLoader<P, T>(
  loader: ChunkLoader<T>,
  select: (value: T) => ComponentType<P>
): ComponentType<P> {
  return lazy(async () => {
    const value = await loader.load();
    return { default: select(value) };
  });
}
