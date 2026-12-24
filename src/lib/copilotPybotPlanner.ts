/**
 * What an AutoPylot (`pybot`) command does against the live state, for the Ship Co-Pilot:
 * status, memory dump, activate/run/switch script, pause, resume, abort/deactivate, read-only
 * trial test, reset memory, list library scripts, and show recent console output.
 * Every mutation is a reducer action (`PYBOT_ACTIVATE`, `PYBOT_PAUSE`, `PYBOT_RESUME`,
 * `PYBOT_DEACTIVATE`, `PYBOT_RESET_MEMORY`); StarBot never mutates state itself. Pure.
 */
import { PYBOT_MEMORY_MAX_BYTES, utf8Bytes } from '@/engine/gameStateMachine.pybot';
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from './formatNumber';
import { readScriptStatusFromMemory } from './pybotCharterConfig';
import { getPyBotConsoleSnapshot } from './pybotConsole';
import { STARTER_SCRIPTS, findPyBotScriptByName, getPyBotLibrarySnapshot } from './pybotLibrary';
import { checkPyBotScript, runPyBotTrial, seedPyBotRng } from './pybotRuntime';
import { pybotModeLabel, pybotStatusRows } from './pybotView';
import { actionPlan, blockedPlan, plural, readOnlyPlan } from './copilotPlanSupport';
import { planLaunchCharter, planOrders } from './copilotPybotCharterPlanner';
import { planHelp, planOpen } from './copilotPybotHelpPlanner';
import type { PybotCommand } from './copilotPybotTypes';
import type { CopilotCardRow, CopilotCommand, CopilotPlan } from './copilotTypes';

const LOG_TAIL_LINES = 10;
const DUMP_VALUE_MAX_CHARS = 80;

// ── Status ───────────────────────────────────────────────────────────────────

function statusHeadline(state: GameState): string {
  const { pybot } = state;
  const label = pybotModeLabel(pybot.mode).toLowerCase();
  if (pybot.mode === 'IDLE' && pybot.scriptId === '') {
    return 'AutoPylot is idle. Say “autopylot survey 3 systems” or “autopylot run” to start.';
  }
  const script = pybot.scriptName ? ` (${pybot.scriptName})` : '';
  const summary = readScriptStatusFromMemory(pybot.memory);
  const statusNote = summary.statusReason ? ` ${summary.statusReason}.` : '';
  const faultNote = pybot.fault
    ? ` Fault: ${pybot.fault.kind} line ${pybot.fault.line}: ${pybot.fault.message}.`
    : '';
  return `AutoPylot is ${summary.completed ? 'completed' : summary.holding && pybot.mode === 'ACTIVE' ? 'holding' : label}${script}.${faultNote || statusNote}`;
}

function planStatus(state: GameState): CopilotPlan {
  return readOnlyPlan('AutoPylot status', {
    text: statusHeadline(state),
    card: { title: 'AutoPylot', rows: pybotStatusRows(state) },
  });
}

// ── Dump memory ──────────────────────────────────────────────────────────────

function formatMemoryValue(value: unknown): string {
  const encoded = JSON.stringify(value);
  return encoded.length > DUMP_VALUE_MAX_CHARS
    ? `${encoded.slice(0, DUMP_VALUE_MAX_CHARS - 1)}…`
    : encoded;
}

function planDump(state: GameState): CopilotPlan {
  const { memory } = state.pybot;
  const json = JSON.stringify(memory);
  const bytes = utf8Bytes(json);
  const entries = Object.entries(memory).sort(([a], [b]) => a.localeCompare(b));
  const sizeLabel = `${formatWholeNumber(bytes)} B / ${formatWholeNumber(PYBOT_MEMORY_MAX_BYTES)} B`;

  if (entries.length === 0) {
    return readOnlyPlan('AutoPylot memory dump', {
      text: `AutoPylot memory is empty (0 keys, ${formatWholeNumber(bytes)} B).`,
      card: {
        title: 'AutoPylot Memory',
        rows: [
          { label: 'Keys', value: '0' },
          { label: 'Size', value: sizeLabel },
        ],
      },
    });
  }

  const rows: CopilotCardRow[] = [
    { label: 'Keys', value: formatWholeNumber(entries.length) },
    { label: 'Size', value: sizeLabel },
    ...entries.map(([key, value]) => ({
      label: key,
      value: formatMemoryValue(value),
    })),
  ];
  const keyNames = entries.map(([key]) => key).join(', ');
  return readOnlyPlan('AutoPylot memory dump', {
    text: `AutoPylot memory: ${plural(entries.length, 'key')} (${sizeLabel}): ${keyNames}.`,
    card: { title: 'AutoPylot Memory', rows },
  });
}

// ── Activate / run / switch script ───────────────────────────────────────────

interface ResolvedScript {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly languageVersion: number;
}

function resolveTargetScript(
  command: Extract<PybotCommand, { kind: 'pybot_activate' }>,
  state: GameState
): ResolvedScript | { readonly error: string } {
  if (command.scriptName !== undefined) {
    const found = findPyBotScriptByName(command.scriptName);
    if (found === undefined) {
      const names = getPyBotLibrarySnapshot()
        .map((entry) => entry.name)
        .join(', ');
      return {
        error: `No AutoPylot script named “${command.scriptName}”. Available scripts: ${names || 'none'}.`,
      };
    }
    return found;
  }
  if (state.pybot.source.trim() !== '' && state.pybot.scriptId.trim() !== '') {
    return {
      id: state.pybot.scriptId,
      name: state.pybot.scriptName || state.pybot.scriptId,
      source: state.pybot.source,
      languageVersion: state.pybot.languageVersion,
    };
  }
  return STARTER_SCRIPTS[0];
}

function planActivate(
  command: Extract<PybotCommand, { kind: 'pybot_activate' }>,
  state: GameState
): CopilotPlan {
  const label = command.scriptName ?? (state.pybot.scriptName || STARTER_SCRIPTS[0].name);
  const intent = `Activate AutoPylot script “${label}”`;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') {
    return blockedPlan(intent, 'AutoPylot cannot be activated on this screen.');
  }
  const resolved = resolveTargetScript(command, state);
  if ('error' in resolved) {
    return blockedPlan(intent, resolved.error);
  }
  const checked = checkPyBotScript(resolved.source);
  if (!checked.ok) {
    const detail = checked.diagnostics
      .slice(0, 3)
      .map((diag) => `line ${diag.span.line}: ${diag.message}`)
      .join('; ');
    return blockedPlan(
      intent,
      `AutoPylot script “${resolved.name}” failed Check: ${detail || 'invalid source'}.`
    );
  }
  const summary = `Activate AutoPylot script “${resolved.name}”`;
  return actionPlan(
    state,
    summary,
    [
      {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: resolved.id,
          scriptName: resolved.name,
          source: resolved.source,
          languageVersion: resolved.languageVersion,
          rng: seedPyBotRng(state.originalSeed),
        },
      },
    ],
    () => ({
      text: `AutoPylot activated with “${resolved.name}”.`,
    })
  );
}

// ── Pause / Resume / Abort (Deactivate) ──────────────────────────────────────

function planPause(state: GameState): CopilotPlan {
  const summary = 'Pause AutoPylot';
  if (state.pybot.mode !== 'ACTIVE') {
    return blockedPlan(
      summary,
      `AutoPylot is not running (currently ${pybotModeLabel(state.pybot.mode).toLowerCase()}).`
    );
  }
  return actionPlan(
    state,
    summary,
    [{ type: 'PYBOT_PAUSE', payload: { reason: 'Paused via StarBot' } }],
    () => ({ text: 'AutoPylot paused. Say “autopylot resume” to continue.' })
  );
}

function planResume(state: GameState): CopilotPlan {
  const summary = 'Resume AutoPylot';
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') {
    return blockedPlan(summary, 'AutoPylot cannot be resumed on this screen.');
  }
  if (state.pybot.mode !== 'PAUSED' && state.pybot.mode !== 'FAULT') {
    return blockedPlan(
      summary,
      `AutoPylot is not paused or faulted (currently ${pybotModeLabel(state.pybot.mode).toLowerCase()}).`
    );
  }
  if (state.pybot.source.trim() === '') {
    return blockedPlan(summary, 'No AutoPylot script loaded. Say “autopylot run” to start one.');
  }
  return actionPlan(state, summary, [{ type: 'PYBOT_RESUME' }], () => ({
    text: `AutoPylot resumed (${state.pybot.scriptName || 'script'}).`,
  }));
}

/** Quit stops the run and keeps the player's assets and the saved script; it always asks first. */
function planDeactivate(state: GameState): CopilotPlan {
  const summary = 'Quit AutoPylot (your credits, cargo, contracts and location are kept)';
  if (state.pybot.mode === 'IDLE') {
    return blockedPlan(summary, 'AutoPylot is already idle.');
  }
  return actionPlan(state, summary, [{ type: 'PYBOT_DEACTIVATE' }], () => ({
    text: 'AutoPylot stopped. Your credits, cargo, contracts, location and map are kept. Activate it again from the PyBot tab.',
  }));
}

// ── Test (read-only trial) ───────────────────────────────────────────────────

function planTest(state: GameState): CopilotPlan {
  const hasActiveSource = state.pybot.source.trim() !== '';
  const source = hasActiveSource ? state.pybot.source : STARTER_SCRIPTS[0].source;
  const label = hasActiveSource
    ? state.pybot.scriptName || 'active script'
    : STARTER_SCRIPTS[0].name;
  const trial = runPyBotTrial(state, source);

  const rows: { readonly label: string; readonly value: string }[] = [
    { label: 'Script', value: label },
    { label: 'Outcome', value: trial.ok ? 'OK' : 'Failed' },
    { label: 'Command', value: trial.commandText ?? 'none' },
    {
      label: 'Planned actions',
      value: trial.plannedActionTypes.length > 0 ? trial.plannedActionTypes.join(', ') : 'none',
    },
    { label: 'Instructions', value: String(trial.instructionsUsed) },
    { label: 'Memory keys', value: String(trial.memoryKeys.length) },
  ];
  if (trial.diagnostics.length > 0) {
    rows.push({
      label: 'Diagnostics',
      value: trial.diagnostics
        .slice(0, 3)
        .map((diag) => `L${diag.span.line}: ${diag.message}`)
        .join('; '),
    });
  }
  if (trial.fault !== null) {
    rows.push({
      label: 'Fault',
      value: `${trial.fault.kind} (line ${trial.fault.line}): ${trial.fault.message}`,
    });
  }
  if (trial.consoleLines.length > 0) {
    rows.push({ label: 'Console', value: trial.consoleLines.slice(-5).join(' | ') });
  }

  let headline: string;
  if (!trial.ok) {
    headline =
      trial.fault !== null
        ? `AutoPylot trial of “${label}” faulted: ${trial.fault.kind} (line ${trial.fault.line}): ${trial.fault.message}.`
        : `AutoPylot trial of “${label}” failed Check with ${plural(trial.diagnostics.length, 'diagnostic')}.`;
  } else if (trial.commandText !== null) {
    headline = `AutoPylot trial of “${label}” returned ${trial.commandText} (${plural(trial.plannedActionTypes.length, 'planned action')}). No state changed.`;
  } else {
    headline = `AutoPylot trial of “${label}” returned no command. No state changed.`;
  }

  return readOnlyPlan('AutoPylot trial test', {
    text: headline,
    card: { title: 'AutoPylot Trial', rows },
  });
}

// ── Reset memory ─────────────────────────────────────────────────────────────

function planResetMemory(state: GameState): CopilotPlan {
  const keyCount = Object.keys(state.pybot.memory).length;
  const summary = 'Reset AutoPylot memory';
  return actionPlan(state, summary, [{ type: 'PYBOT_RESET_MEMORY' }], () => ({
    text: `AutoPylot memory cleared (${plural(keyCount, 'key')} removed).`,
  }));
}

// ── List scripts ─────────────────────────────────────────────────────────────

function planListScripts(): CopilotPlan {
  const scripts = getPyBotLibrarySnapshot();
  if (scripts.length === 0) {
    return readOnlyPlan('AutoPylot script library', {
      text: 'No AutoPylot scripts in the library.',
    });
  }
  const rows = scripts.map((script) => ({
    label: script.name,
    value: script.builtIn ? `${script.id} (built-in)` : script.id,
  }));
  const names = scripts.map((script) => script.name).join(', ');
  return readOnlyPlan('AutoPylot script library', {
    text: `${plural(scripts.length, 'AutoPylot script')}: ${names}.`,
    card: { title: 'AutoPylot Scripts', rows },
  });
}

// ── Log ──────────────────────────────────────────────────────────────────────

function planLog(): CopilotPlan {
  const snapshot = getPyBotConsoleSnapshot();
  if (snapshot.length === 0) {
    return readOnlyPlan('AutoPylot console log', { text: 'The AutoPylot console is empty.' });
  }
  const tail = snapshot.slice(-LOG_TAIL_LINES);
  const lines = tail.map((entry) => `[${entry.kind}] ${entry.message}`);
  const rows = tail.map((entry) => ({
    label: `#${entry.seq} ${entry.kind}`,
    value: entry.message,
  }));
  return readOnlyPlan('AutoPylot console log', {
    text: `Last ${plural(tail.length, 'AutoPylot console line')}:\n${lines.join('\n')}`,
    card: { title: 'AutoPylot Console', rows },
  });
}

// ── Dispatch ─────────────────────────────────────────────────────────────────

const PYBOT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'pybot_status',
  'pybot_dump',
  'pybot_activate',
  'pybot_launch_charter',
  'pybot_orders',
  'pybot_pause',
  'pybot_resume',
  'pybot_deactivate',
  'pybot_test',
  'pybot_reset_memory',
  'pybot_list_scripts',
  'pybot_log',
  'pybot_help',
  'pybot_open',
]);

export function isPybotCommand(command: CopilotCommand): command is PybotCommand {
  return PYBOT_KINDS.has(command.kind);
}

/** The plan for one AutoPylot command. */
export function planPybotCommand(command: PybotCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'pybot_status':
      return planStatus(state);
    case 'pybot_dump':
      return planDump(state);
    case 'pybot_activate':
      return planActivate(command, state);
    case 'pybot_launch_charter':
      return planLaunchCharter(command, state);
    case 'pybot_orders':
      return planOrders(command, state);
    case 'pybot_pause':
      return planPause(state);
    case 'pybot_resume':
      return planResume(state);
    case 'pybot_deactivate':
      return planDeactivate(state);
    case 'pybot_test':
      return planTest(state);
    case 'pybot_reset_memory':
      return planResetMemory(state);
    case 'pybot_list_scripts':
      return planListScripts();
    case 'pybot_log':
      return planLog();
    case 'pybot_help':
      return planHelp();
    case 'pybot_open':
      return planOpen();
  }
}
