import type { ScriptShell } from '../library/scriptStore';

export function newScriptId(): string {
  return crypto.randomUUID();
}

/** A data URL needs no revoking, and a script is at most 32 KB, far below the URL limit of any browser. */
function downloadText(fileName: string, text: string): void {
  const link = document.createElement('a');
  link.setAttribute('href', `data:text/x-python;charset=utf-8,${encodeURIComponent(text)}`);
  link.setAttribute('download', fileName);
  document.body.append(link);
  link.click();
  link.remove();
}

export const browserShell: ScriptShell = Object.freeze({
  readText: (file: File) => file.text(),
  download: downloadText,
  newId: newScriptId,
});
