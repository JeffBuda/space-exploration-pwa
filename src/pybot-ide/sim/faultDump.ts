import type { JsonObject, PyBotFault } from '@/pybot/runner';

export const MAX_DUMP_BYTES = 131_072;
export const MAX_LAST_COMMANDS = 25;

export interface FaultDumpInput {
  readonly source: string;
  readonly fault: PyBotFault;
  readonly memory: JsonObject;
  readonly lastCommands: readonly string[];
  readonly seed: string;
  readonly phase: string;
}

const byteSize = (text: string): number => new TextEncoder().encode(text).length;

function fitText(text: string, maxBytes: number): string {
  if (byteSize(text) <= maxBytes) return text;
  const approx = Math.max(0, Math.floor(maxBytes / 2));
  const candidate = text.slice(0, approx);
  return byteSize(candidate) <= maxBytes ? candidate : fitText(candidate, Math.floor(approx / 2));
}

export function buildFaultDump(input: FaultDumpInput): string {
  const base = {
    source: input.source,
    fault: input.fault,
    memory: input.memory,
    lastCommands: input.lastCommands.slice(-MAX_LAST_COMMANDS),
    seed: input.seed,
    phase: input.phase,
  };
  const candidates = [
    base,
    { ...base, memory: {}, truncated: true },
    {
      ...base,
      fault: { ...input.fault, memoryKeys: [] },
      memory: {},
      lastCommands: [],
      truncated: true,
    },
    {
      ...base,
      source: fitText(input.source, 64_000),
      fault: {
        ...input.fault,
        memoryKeys: [],
        message: fitText(input.fault.message, 4_000),
        stack: input.fault.stack.slice(0, 20),
      },
      memory: {},
      lastCommands: [],
      truncated: true,
    },
  ];
  const fitted = candidates
    .map((item) => JSON.stringify(item, null, 2))
    .find((json) => byteSize(json) <= MAX_DUMP_BYTES);
  return fitted ?? JSON.stringify({ truncated: true, seed: input.seed, phase: input.phase });
}
