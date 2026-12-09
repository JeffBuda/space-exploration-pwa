// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareOrDownload } from './shareOrDownload';

const FILE = new File(['{}'], 'minigame-x.json', { type: 'application/json' });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'canShare');
  Reflect.deleteProperty(navigator, 'share');
});

describe('shareOrDownload', () => {
  it('opens the share sheet with the file where files can be shared', () => {
    const share = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { canShare: () => true, share });
    shareOrDownload(FILE);
    expect(share).toHaveBeenCalledWith({ files: [FILE], title: 'minigame-x.json' });
  });

  it('ignores a share the player dismissed', async () => {
    Object.assign(navigator, {
      canShare: () => true,
      share: () => Promise.reject(new DOMException('cancelled', 'AbortError')),
    });
    expect(() => {
      shareOrDownload(FILE);
    }).not.toThrow();
    await Promise.resolve();
  });

  it('downloads the file through a temporary link when sharing is unavailable, then revokes it', () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: () => 'blob:fake', revokeObjectURL: revoke });
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push(`${this.download}|${this.href}`);
    });
    shareOrDownload(FILE);
    expect(clicked).toEqual(['minigame-x.json|blob:fake']);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(revoke).toHaveBeenCalledWith('blob:fake');
  });

  it('downloads when the browser cannot share this file', () => {
    Object.assign(navigator, { canShare: () => false, share: vi.fn() });
    Object.assign(URL, { createObjectURL: () => 'blob:fake', revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    shareOrDownload(FILE);
    expect(click).toHaveBeenCalledTimes(1);
  });
});
