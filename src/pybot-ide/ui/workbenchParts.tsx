import { StatusBadge } from '@/components/elements/StatusBadge';
import type { IdeProblem } from '../check/problems';
import { scriptViewSnapshot } from '../sim/session';
import { ConsolePanel } from './ConsolePanel';
import type { IdeElement } from './element';
import { GameLogPane } from './GameLogPane';
import { IdePane } from './IdePane';
import { MemoryPanel } from './MemoryPanel';
import type { PanelProps } from './panelProps';
import { ProblemsPanel } from './ProblemsPanel';
import { EngineTruthPanel, ScriptViewPanel } from './StateViewerPanel';

export function ScriptViewPane({ state }: PanelProps): IdeElement {
  return (
    <IdePane id="scriptView" badge={<StatusBadge compact>Read-only</StatusBadge>}>
      <ScriptViewPanel scriptView={scriptViewSnapshot(state.gameState, state.pybot)} />
    </IdePane>
  );
}

export function EngineTruthPane({ state }: PanelProps): IdeElement {
  return (
    <IdePane
      id="engineTruth"
      badge={
        <StatusBadge tone="caution" compact>
          scripts cannot see this
        </StatusBadge>
      }
    >
      <EngineTruthPanel gameState={state.gameState} />
    </IdePane>
  );
}

export function CheckPane({ problems }: { readonly problems: readonly IdeProblem[] }): IdeElement {
  return (
    <IdePane id="check">
      <ProblemsPanel problems={problems} />
    </IdePane>
  );
}

export function ConsolePane({ state, commands }: PanelProps): IdeElement {
  return (
    <IdePane id="console">
      <ConsolePanel
        summary={state.lastRunSummary}
        consoleLines={state.consoleLines}
        counters={state.pybot.counters}
        pybotMode={state.pybot.mode}
        lastCommands={state.lastCommands}
        onCopyDump={commands.copyFaultDump}
      />
    </IdePane>
  );
}

export function MemoryPane({ state }: PanelProps): IdeElement {
  const trial = state.lastTrial;
  const preview = trial !== null && trial.status !== 'check-error' ? trial.memoryAfter : null;
  return (
    <IdePane
      id="memory"
      badge={
        preview === null ? null : (
          <StatusBadge tone="caution" compact>
            Trial preview
          </StatusBadge>
        )
      }
    >
      <MemoryPanel memory={preview ?? state.pybot.memory} />
    </IdePane>
  );
}

export function LogPane({ state, commands }: PanelProps): IdeElement {
  return (
    <IdePane id="log">
      <GameLogPane
        log={state.gameLog}
        runs={state.vmRuns}
        gameState={state.gameState}
        onCopy={commands.copyLog}
      />
    </IdePane>
  );
}
