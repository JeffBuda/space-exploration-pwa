import { describe, expect, it, vi } from 'vitest';
import { chunkLoader } from './lazyChunk';

describe('chunkLoader', () => {
  it('loads once and shares the cached promise', async () => {
    const load = vi.fn(() => Promise.resolve('chunk'));
    const loader = chunkLoader(load);
    await expect(loader.load()).resolves.toBe('chunk');
    await expect(loader.load()).resolves.toBe('chunk');
    expect(load).toHaveBeenCalledOnce();
  });

  it('retries a transient failure within one load', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('precache race'))
      .mockResolvedValueOnce('chunk');
    const loader = chunkLoader(load);
    await expect(loader.load()).resolves.toBe('chunk');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not cache a final failure: the next load fetches again', async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce('chunk');
    const loader = chunkLoader(load);
    await expect(loader.load()).rejects.toThrow('offline');
    expect(load).toHaveBeenCalledTimes(3);
    await expect(loader.load()).resolves.toBe('chunk');
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('preload swallows failures and leaves the chunk retryable', async () => {
    const load = vi.fn(() => Promise.reject(new Error('offline')));
    const loader = chunkLoader(load, { attempts: 1 });
    await expect(loader.preload()).resolves.toBeUndefined();
    await expect(loader.load()).rejects.toThrow('offline');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('reset drops a cached success', async () => {
    const load = vi.fn(() => Promise.resolve('chunk'));
    const loader = chunkLoader(load);
    await loader.load();
    loader.reset();
    await loader.load();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
