const REVOKE_DELAY_MS = 10_000;

function clickDownloadLink(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Hands `file` to the share sheet, or downloads it where sharing files is unsupported. Call it
 * synchronously from the tap handler: an `await` before it can cost iOS the user gesture.
 */
export function shareOrDownload(file: File): void {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: file.name }).catch(() => undefined);
    return;
  }
  const url = URL.createObjectURL(file);
  clickDownloadLink(url, file.name);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_DELAY_MS);
}
