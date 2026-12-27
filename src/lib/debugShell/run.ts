/** Running a parsed pipeline against the game: build the source's rows, apply each stage, and collect what the chat must do. */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { checkView } from './checkView';
import type { DebugHostData } from './hostTypes';
import { applyFilter } from './filters';
import { catView, findView, viewOf } from './findRows';
import { helpText } from './help';
import { mapToolView } from './mapViews';
import { dockStep, moveStep } from './movement';
import {
  removalActions,
  removalDone,
  removalFromRef,
  removalFromTargets,
  removalFromView,
  removalLine,
  removalSummary,
  type RemovalPlan,
} from './removal';
import { exportText, renderView } from './render';
import { sourceOf } from './sources';
import { isToolSource, toolView } from './toolSource';
import { confirmationFor, isToolWrite, type Confirmation } from './toolWrites';
import { isoStamp } from './stamp';
import { reshapeStage } from './stages';
import { runWrite } from './writes';
import type {
  Correction,
  DebugOutcome,
  DebugPipeline,
  DebugRow,
  DebugSource,
  DebugStage,
  DebugView,
  Parsed,
  WriteCommand,
  WriteDone,
} from './types';

export interface RunInput {
  readonly state: GameState;
  readonly view: DebugView | null;
  readonly nowMs: number;
  readonly line: string;
  readonly confirmed?: boolean;
  readonly host?: DebugHostData | null;
  readonly chat?: readonly string[];
}

const NO_VIEW =
  'There is no result to work with yet. List something first, for example "debug ls systems", or name a place: "debug move <system>".';

function listView(
  source: Extract<DebugSource, { kind: 'list' }>,
  input: RunInput
): Parsed<DebugView> {
  const noun = sourceOf(source.noun);
  let rows = noun.rows(input.state);
  for (const filter of source.filters) {
    const next = applyFilter(rows, filter, input.state);
    if (!next.ok) return next;
    rows = next.value;
  }
  return { ok: true, value: viewOf(noun, rows, input.line, noun.header?.(input.state) ?? null) };
}

function placeView(placeId: string, input: RunInput): DebugView {
  const row: DebugRow = { id: placeId, name: '', place: placeId, fields: {} };
  return { ...viewOf(sourceOf('systems'), [row], input.line), columns: [] };
}

const WHERE_TO =
  'Where to? Name a place, for example "debug move kepler-186", or list something and say "then move".';

/** What to say when a line needs the last result and there is none. */
function missingView(stages: readonly DebugStage[]): string {
  const first = stages.at(0);
  return first?.op === 'move' && first.row === null && !first.dest ? WHERE_TO : NO_VIEW;
}

function startView(
  source: DebugSource,
  input: RunInput,
  stages: readonly DebugStage[]
): Parsed<DebugView | null> {
  if (isToolSource(source)) {
    return toolView(source, {
      state: input.state,
      host: input.host ?? null,
      chat: input.chat ?? [],
      line: input.line,
    });
  }
  switch (source.kind) {
    case 'help':
      return { ok: true, value: null };
    case 'list':
      return listView(source, input);
    case 'cat':
      return catView(source.noun, source.ref, input.state, input.line);
    case 'find':
      return { ok: true, value: findView(source.query, input.state, input.line) };
    case 'view':
      if (input.view !== null) return { ok: true, value: input.view };
      if (stages.at(0)?.op === 'dock')
        return { ok: true, value: placeView(input.state.currentLocationId, input) };
      return { ok: false, error: missingView(stages) };
    case 'move':
      return { ok: true, value: placeView(source.placeId, input) };
    case 'write':
      return { ok: true, value: null };
    case 'check':
      return { ok: true, value: checkView(input.state, input.line) };
    case 'path':
    case 'neighbors':
    case 'map':
      return mapToolView(source, input.state, input.line);
  }
}

interface Work {
  view: DebugView;
  state: GameState;
  readonly actions: GameAction[];
  readonly messages: string[];
  copyText: string | null;
  removal: RemovalPlan | null;
}

const exportOf = (work: Work, input: RunInput): string =>
  exportText(work.view, { seed: input.state.originalSeed, stamp: isoStamp(input.nowMs) });

function note(work: Work, stage: Extract<DebugStage, { op: 'note' }>, input: RunInput): void {
  const rows = work.view.rows.length;
  if (rows === 0) {
    work.messages.push('There are no rows to save.');
    return;
  }
  const title = stage.title ?? `Debug: ${work.view.source.replace(/^\s*(debug|dbg)\s+/i, '')}`;
  work.actions.push({ type: 'NOTE_CREATE', payload: { title, body: exportOf(work, input) } });
  work.messages.push(
    `Saved ${String(rows)} ${rows === 1 ? 'row' : 'rows'} to a new note called “${title}”.`
  );
}

function copy(work: Work, input: RunInput): void {
  const rows = work.view.rows.length;
  if (rows === 0) {
    work.messages.push('There are no rows to copy.');
    return;
  }
  work.copyText = exportOf(work, input);
  work.messages.push(`Copying ${String(rows)} ${rows === 1 ? 'row' : 'rows'} to the clipboard.`);
}

function applyStep(
  work: Work,
  step: Parsed<{ actions: readonly GameAction[]; text: string; next: GameState }>
): string | null {
  if (!step.ok) return step.error;
  work.actions.push(...step.value.actions);
  work.messages.push(step.value.text);
  work.state = step.value.next;
  return null;
}

function move(work: Work, stage: Extract<DebugStage, { op: 'move' }>): string | null {
  const row = work.view.rows.at((stage.row ?? 1) - 1);
  if (row === undefined) {
    return stage.row === null
      ? 'There is no row to move to.'
      : `There is no row ${String(stage.row)}.`;
  }
  const placeId = stage.dest ? (row.destPlace ?? row.place) : row.place;
  if (placeId === undefined) return `“${row.id}” has no place to go to.`;
  return applyStep(work, moveStep(work.state, placeId));
}

/** Runs one stage. Returns an error text when the stage cannot run, else null. */
function runStage(work: Work, stage: DebugStage, input: RunInput): string | null {
  const shaped = reshapeStage(work.view, stage, work.state);
  if (shaped !== null) {
    if (!shaped.ok) return shaped.error;
    work.view = shaped.value;
    return null;
  }
  if (stage.op === 'note') note(work, stage, input);
  else if (stage.op === 'copy') copy(work, input);
  else if (stage.op === 'move') return move(work, stage);
  else if (stage.op === 'dock') return applyStep(work, dockStep(work.state));
  else if (stage.op === 'rm') return planRemoval(work);
  return null;
}

const ALONE =
  '“rm” asks before it removes, so it has to be the only step that changes anything. Run the other steps in their own line.';

function planRemoval(work: Work): string | null {
  if (work.actions.length > 0 || work.copyText !== null) return ALONE;
  const plan = removalFromView(work.view);
  if (!plan.ok) return plan.error;
  work.removal = plan.value;
  return null;
}

const fixes = (corrections: readonly Correction[]): string[] =>
  corrections.map(({ typed, meant }) => `I took “${typed}” to mean ${meant}.`);

const outcomeOf = (
  text: string,
  view: DebugView | null,
  more: Partial<DebugOutcome> = {}
): DebugOutcome => ({
  text,
  view,
  actions: [],
  copyText: null,
  blocked: null,
  confirm: null,
  effect: null,
  ...more,
});

function failed(error: string, view: DebugView | null): DebugOutcome {
  return outcomeOf(error, view, { blocked: error });
}

/** What an `rm` does: ask first, and once the player has agreed, run the exact line that was asked about. */
function removalOutcome(plan: RemovalPlan, input: RunInput, view: DebugView | null): DebugOutcome {
  if (input.confirmed === true) {
    return outcomeOf(removalDone(plan), view, { actions: removalActions(plan) });
  }
  const summary = removalSummary(plan);
  return outcomeOf(
    `${summary}. Say yes to remove ${plan.targets.length === 1 ? 'it' : 'them'}.`,
    view,
    {
      confirm: { line: removalLine(plan), summary },
    }
  );
}

const ASKS_ALONE =
  'That line asks before it changes anything, so it has to be the only step. Run the other steps in their own line.';

/** A line that replaces the run or a snapshot: say what it does and wait for a yes. */
function askOutcome(ask: Confirmation, input: RunInput): DebugOutcome {
  return outcomeOf(`${ask.summary}. Say yes to go ahead.`, input.view, { confirm: ask });
}

function removalOfWrite(write: WriteCommand, state: GameState): Parsed<RemovalPlan> | null {
  if (write.cmd === 'removeIds') return removalFromTargets(write.targets, state);
  if (write.cmd === 'remove') return removalFromRef(write.noun, write.ref, state);
  return null;
}

function runStages(
  work: Work,
  stages: readonly DebugStage[],
  corrections: readonly Correction[],
  input: RunInput
): DebugOutcome {
  for (const stage of stages) {
    const error = runStage(work, stage, input);
    if (error !== null) return failed(error, input.view);
  }
  if (work.removal !== null) return removalOutcome(work.removal, input, input.view);
  const body = work.messages.length > 0 ? work.messages.join('\n') : renderView(work.view);
  return outcomeOf([...fixes(corrections), body].join('\n'), work.view, {
    actions: work.actions,
    copyText: work.copyText,
  });
}

function workOf(view: DebugView, input: RunInput): Work {
  return { view, state: input.state, actions: [], messages: [], copyText: null, removal: null };
}

/** A line that opens with new, rm, set or skip: do it, then carry on with any stages that follow. */
function runWriteSource(
  write: WriteCommand,
  stages: readonly DebugStage[],
  corrections: readonly Correction[],
  input: RunInput
): DebugOutcome {
  const removal = removalOfWrite(write, input.state);
  if (removal !== null) {
    return removal.ok
      ? removalOutcome(removal.value, input, input.view)
      : failed(removal.error, input.view);
  }
  if (write.cmd === 'remove' || write.cmd === 'removeIds') return failed(NO_VIEW, input.view);
  const ask =
    isToolWrite(write) && input.confirmed !== true
      ? confirmationFor(write, input.host ?? null)
      : null;
  if (ask !== null)
    return stages.length > 0 ? failed(ASKS_ALONE, input.view) : askOutcome(ask, input);
  const made = runWrite(write, input.state, input.line, input.host ?? null);
  if (!made.ok) return failed(made.error, input.view);
  return continueAfter(made.value, stages, corrections, input);
}

function continueAfter(
  made: WriteDone,
  stages: readonly DebugStage[],
  corrections: readonly Correction[],
  input: RunInput
): DebugOutcome {
  if (made.view === null) {
    return stages.length > 0
      ? failed(
          `${made.text}\nThere is no result to carry on with. Nothing was changed.`,
          input.view
        )
      : outcomeOf(made.text, input.view, { actions: made.actions, effect: made.effect ?? null });
  }
  const work: Work = {
    ...workOf(made.view, input),
    state: made.next,
    actions: [...made.actions],
    messages: [made.text],
  };
  return runStages(work, stages, corrections, input);
}

export function runDebug(
  parsed: { readonly pipeline: DebugPipeline; readonly corrections: readonly Correction[] },
  input: RunInput
): DebugOutcome {
  const { source, stages } = parsed.pipeline;
  if (source.kind === 'help') return outcomeOf(helpText(source.topic), input.view);
  if (source.kind === 'write')
    return runWriteSource(source.write, stages, parsed.corrections, input);
  const start = startView(source, input, stages);
  if (!start.ok) return failed(start.error, input.view);
  if (start.value === null) return failed(NO_VIEW, input.view);
  const all: readonly DebugStage[] =
    source.kind === 'move' ? [{ op: 'move', row: 1, dest: false }, ...stages] : stages;
  return runStages(workOf(start.value, input), all, parsed.corrections, input);
}
