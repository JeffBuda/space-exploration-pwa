import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { manifestMatches, registryCommands, renderManifest } from './buildApiManifest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REGISTRY = readFileSync(
  join(resolve(here, '..', '..'), 'src', 'engine', 'commands.ts'),
  'utf8'
);

const SAMPLE = `export const COMMANDS = {
  WARP: {
    callers: ['ui'],
    risk: 'navigate',
    args: [],
    pybot: 'warp',
  },
  ABORT_LANDING: {
    callers: ['starbot'],
    risk: 'internal',
    args: [],
  },
  ACK: {
    callers: ['ui'],
    risk: 'navigate',
    args: [],
    pybot: 'acknowledge_result',
  },
} as const;
`;

describe('pybot:manifest: the PyBot names come from the command registry (R4)', () => {
  it('lists the registry action that PyBot can call, with its PyBot name', () => {
    expect(registryCommands(REGISTRY)).toContainEqual({
      action: 'MINIGAME_ACKNOWLEDGE_RESULT',
      pybot: 'acknowledge_result',
    });
  });

  it('leaves out an action with no pybot line, so PyBot cannot call it (default deny, PB-100)', () => {
    expect(registryCommands(SAMPLE).map((command) => command.action)).not.toContain(
      'ABORT_LANDING'
    );
  });

  it('sorts the PyBot names, so the manifest does not change when entries are reordered', () => {
    expect(registryCommands(SAMPLE)).toEqual([
      { action: 'ACK', pybot: 'acknowledge_result' },
      { action: 'WARP', pybot: 'warp' },
    ]);
  });

  it('refuses two registry entries that use one PyBot name', () => {
    const duplicated = SAMPLE.replace("pybot: 'acknowledge_result'", "pybot: 'warp'");
    expect(() => registryCommands(duplicated)).toThrow(
      /two registry entries use the PyBot name warp/
    );
  });

  it('renders the same text for the same registry, names its source, and ends with a newline', () => {
    const rendered = renderManifest(REGISTRY);
    expect(renderManifest(REGISTRY)).toBe(rendered);
    expect(rendered.endsWith('\n')).toBe(true);
    expect(JSON.parse(rendered).generatedFrom).toBe('src/engine/commands.ts');
  });

  it('tolerates CRLF line endings when checking a committed manifest', () => {
    const rendered = renderManifest(REGISTRY);
    const crlf = rendered.replace(/\n/g, '\r\n');
    expect(manifestMatches(crlf, rendered)).toBe(true);
    expect(manifestMatches(null, rendered)).toBe(false);
    expect(manifestMatches('{}\n', rendered)).toBe(false);
  });
});
