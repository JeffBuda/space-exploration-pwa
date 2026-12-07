// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { downloadTextFile } from './downloadFile';

describe('downloadTextFile', () => {
  afterEach(() => vi.restoreAllMocks());

  it('clicks a temporary link carrying the file name, then cleans up', () => {
    const create = vi.fn(() => 'blob:fake');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicked: Array<{ href: string; download: string }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push({ href: this.href, download: this.download });
    });

    downloadTextFile('copilot-log-x.txt', 'hello');

    expect(clicked).toEqual([{ href: 'blob:fake', download: 'copilot-log-x.txt' }]);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/plain', size: 5 }));
    expect(revoke).toHaveBeenCalledWith('blob:fake');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('honours a custom MIME type', () => {
    const create = vi.fn(() => 'blob:fake');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadTextFile('save.json', '{}', 'application/json');
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/json' }));
  });
});
