import type { InstructionRecord } from './instructionTrace';

const SEQ_WIDTH = 5;
const KIND_WIDTH = 22;

/**
 * One record as a fixed-column line, for the IDE log and the game's Copy button:
 * `#00006 L5:9      +1  =6     BinOp                 -> 7`. The text after `->` is the value the expression produced.
 */
export function formatInstruction(record: InstructionRecord): string {
  const seq = String(record.seq).padStart(SEQ_WIDTH, '0');
  const where = `L${String(record.line)}:${String(record.col)}`.padEnd(9);
  const cost = `+${String(record.cost)}`.padStart(3);
  const total = `=${String(record.total)}`.padEnd(7);
  const what =
    record.result === undefined
      ? record.kind
      : `${record.kind.padEnd(KIND_WIDTH)}-> ${record.result}`;
  return `#${seq} ${where}${cost}  ${total}${what}`;
}

/** A trace as text, one record per line, in the order the charges were made. */
export function formatTrace(trace: readonly InstructionRecord[]): string {
  return trace.map(formatInstruction).join('\n');
}
