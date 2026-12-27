/** Reading a whole `debug …` line into a pipeline: one source, then the stages that shape or export its rows. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { DEBUG_LEAD } from '../debugLine';
import { parseFirstSegment } from './parseSource';
import { parseStageWords } from './parseStages';
import { splitSegments, tokenize } from './tokens';
import type { Correction, DebugPipeline, DebugStage, Parsed, ParsedDebug } from './types';

const WRITING_STAGES: ReadonlySet<DebugStage['op']> = new Set(['note', 'move', 'dock', 'rm']);
const WRITING_SOURCES: ReadonlySet<DebugPipeline['source']['kind']> = new Set(['move', 'write']);

/** True when running the pipeline changes the game: a move, a dock, a new note, or any new, rm, set or skip. */
export function writesGame(pipeline: DebugPipeline): boolean {
  return (
    WRITING_SOURCES.has(pipeline.source.kind) ||
    pipeline.stages.some((stage) => WRITING_STAGES.has(stage.op))
  );
}

function suggestion(line: string, corrections: readonly Correction[]): string {
  return corrections.reduce(
    (text, { typed, meant }) =>
      text.replace(new RegExp(`\\b${typed.replace(/[^\w-]/g, '')}\\b`, 'i'), meant),
    line.trim()
  );
}

/** A line with a fixed typo may read, but it may not change the game until the player confirms the fix. */
function refuseCorrectedWrite(line: string, parsed: ParsedDebug): Parsed<ParsedDebug> {
  if (parsed.corrections.length === 0 || !writesGame(parsed.pipeline))
    return { ok: true, value: parsed };
  const fixed = parsed.corrections.map(({ typed, meant }) => `“${typed}” as ${meant}`).join(', ');
  return {
    ok: false,
    error: `I read ${fixed}, and that line changes the game. Did you mean “${suggestion(line, parsed.corrections)}”? Say it exactly and I will run it.`,
  };
}

export function parseDebugLine(line: string, state: GameState): Parsed<ParsedDebug> {
  const corrections: Correction[] = [];
  const ctx = { state, corrections };
  const segments = splitSegments(tokenize(line.replace(DEBUG_LEAD, '')));
  const later = segments.slice(1);
  const head = parseFirstSegment(segments.at(0) ?? [], ctx);
  if (!head.ok) return head;
  const stages: DebugStage[] = [...head.value.stages];
  for (const segment of later) {
    const parsed = parseStageWords(segment, ctx);
    if (!parsed.ok) return parsed;
    stages.push(...parsed.value);
  }
  const removal = stages.findIndex((stage) => stage.op === 'rm');
  if (removal >= 0 && removal < stages.length - 1) {
    return { ok: false, error: '“rm” has to be the last step of a line, because it asks first.' };
  }
  return refuseCorrectedWrite(line, {
    pipeline: { source: head.value.source, stages },
    corrections,
  });
}
