/**
 * What a PyBot command does against the live state, for the Ship Co-Pilot: status, activate a
 * library script, deactivate, read-only trial test, reset memory, list library scripts, and
 * show recent console output. Every mutation is a reducer action (`PYBOT_ACTIVATE`,
 * `PYBOT_DEACTIVATE`, `PYBOT_RESET_MEMORY`); StarBot never mutates state itself. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { getPyBotConsoleSnapshot } from './pybotConsole';
import { STARTER_SCRIPTS, findPyBotScriptByName, getPyBotLibrarySnapshot } from './pybotLibrary';
import { checkPyBotScript, runPyBotTrial, seedPyBotRng } from './pybotRuntime';
import { pybotModeLabel, pybotStatusRows } from './pybotView';
import { actionPlan, blockedPlan, plural, readOnlyPlan } from './copilotPlanSupport';
import type { PybotCommand } from './copilotPybotTypes';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const LOG_TAIL_LINES = 10;

// ── Status ───────────────────────────────────────────────────────────────────

function statusHeadline(state: GameState): string {
  const { pybot } = state;
  const label = pybotModeLabel(pybot.mode).toLowerCase();
  if (pybot.mode === 'IDLE' && pybot.scriptId === '') {
    return 'PyBot is idle. Say “pybot activate Starter Miner” to start a script.';
  }
  const script = pybot.scriptName ? ` (${pybot.scriptName})` : '';
  const faultNote = pybot.fault
    ? ` Fault: ${pybot.fault.kind} line ${pybot.fault.line}: ${pybot.fault.message}.`
    : '';
  return `PyBot is ${label}${script}.${faultNote}`;
}

function planStatus(state: GameState): CopilotPlan {
  return readOnlyPlan('PyBot status', {
    text: statusHeadline(state),
    card: { title: 'PyBot', rows: pybotStatusRows(state) },
  });
}

// ── Activate ─────────────────────────────────────────────────────────────────

function planActivate(
  command: Extract<PybotCommand, { kind: 'pybot_activate' }>,
  state: GameState
): CopilotPlan {
  const intent = `Activate PyBot script “${command.scriptName}”`;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') {
    return blockedPlan(intent, 'PyBot cannot be activated on this screen.');
  }
  const script = findPyBotScriptByName(command.scriptName);
  if (script === undefined) {
    const names = getPyBotLibrarySnapshot()
      .map((entry) => entry.name)
      .join(', ');
    return blockedPlan(
      intent,
      `No PyBot script named “${command.scriptName}”. Available scripts: ${names || 'none'}.`
    );
  }
  const checked = checkPyBotScript(script.source);
  if (!checked.ok) {
    const detail = checked.diagnostics
      .slice(0, 3)
      .map((diag) => `line ${diag.span.line}: ${diag.message}`)
      .join('; ');
    return blockedPlan(
      intent,
      `PyBot script “${script.name}” failed Check: ${detail || 'invalid source'}.`
    );
  }
  const pausesAutobot = state.autobot.mode === 'ACTIVE';
  const autobotNote = pausesAutobot ? ' (will pause AutoBot)' : '';
  const summary = `Activate PyBot script “${script.name}”${autobotNote}`;
  return actionPlan(
    state,
    summary,
    [
      {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: script.id,
          scriptName: script.name,
          source: script.source,
          languageVersion: script.languageVersion,
          rng: seedPyBotRng(state.originalSeed),
        },
      },
    ],
    () => ({
      text: pausesAutobot
        ? `PyBot activated with “${script.name}”. AutoBot has been paused.`
        : `PyBot activated with “${script.name}”.`,
    })
  );
}

// ── Deactivate ───────────────────────────────────────────────────────────────

function planDeactivate(state: GameState): CopilotPlan {
  const summary = 'Deactivate PyBot';
  if (state.pybot.mode === 'IDLE') {
    return blockedPlan(summary, 'PyBot is already idle.');
  }
  return actionPlan(state, summary, [{ type: 'PYBOT_DEACTIVATE' }], () => ({
    text: 'PyBot deactivated.',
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
        ? `PyBot trial of “${label}” faulted: ${trial.fault.kind} (line ${trial.fault.line}): ${trial.fault.message}.`
        : `PyBot trial of “${label}” failed Check with ${plural(trial.diagnostics.length, 'diagnostic')}.`;
  } else if (trial.commandText !== null) {
    headline = `PyBot trial of “${label}” returned ${trial.commandText} (${plural(trial.plannedActionTypes.length, 'planned action')}). No state changed.`;
  } else {
    headline = `PyBot trial of “${label}” returned no command. No state changed.`;
  }

  return readOnlyPlan('PyBot trial test', {
    text: headline,
    card: { title: 'PyBot Trial', rows },
  });
}

// ── Reset memory ─────────────────────────────────────────────────────────────

function planResetMemory(state: GameState): CopilotPlan {
  const keyCount = Object.keys(state.pybot.memory).length;
  const summary = 'Reset PyBot memory';
  return actionPlan(state, summary, [{ type: 'PYBOT_RESET_MEMORY' }], () => ({
    text: `PyBot memory cleared (${plural(keyCount, 'key')} removed).`,
  }));
}

// ── List scripts ─────────────────────────────────────────────────────────────

function planListScripts(): CopilotPlan {
  const scripts = getPyBotLibrarySnapshot();
  if (scripts.length === 0) {
    return readOnlyPlan('PyBot script library', { text: 'No PyBot scripts in the library.' });
  }
  const rows = scripts.map((script) => ({
    label: script.name,
    value: script.builtIn ? `${script.id} (built-in)` : script.id,
  }));
  const names = scripts.map((script) => script.name).join(', ');
  return readOnlyPlan('PyBot script library', {
    text: `${plural(scripts.length, 'PyBot script')}: ${names}.`,
    card: { title: 'PyBot Scripts', rows },
  });
}

// ── Log ──────────────────────────────────────────────────────────────────────

function planLog(): CopilotPlan {
  const snapshot = getPyBotConsoleSnapshot();
  if (snapshot.length === 0) {
    return readOnlyPlan('PyBot console log', { text: 'The PyBot console is empty.' });
  }
  const tail = snapshot.slice(-LOG_TAIL_LINES);
  const lines = tail.map((entry) => `[${entry.kind}] ${entry.message}`);
  const rows = tail.map((entry) => ({
    label: `#${entry.seq} ${entry.kind}`,
    value: entry.message,
  }));
  return readOnlyPlan('PyBot console log', {
    text: `Last ${plural(tail.length, 'PyBot console line')}:\n${lines.join('\n')}`,
    card: { title: 'PyBot Console', rows },
  });
}

// ── Dispatch ─────────────────────────────────────────────────────────────────

const PYBOT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'pybot_status',
  'pybot_activate',
  'pybot_deactivate',
  'pybot_test',
  'pybot_reset_memory',
  'pybot_list_scripts',
  'pybot_log',
]);

export function isPybotCommand(command: CopilotCommand): command is PybotCommand {
  return PYBOT_KINDS.has(command.kind);
}

/** The plan for one PyBot command. */
export function planPybotCommand(command: PybotCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'pybot_status':
      return planStatus(state);
    case 'pybot_activate':
      return planActivate(command, state);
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
  }
}
