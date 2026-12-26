import { GameLogViewer, type GameLogExtraFilter } from '@/components/elements/GameLogViewer';
import { createLogNames } from '@/components/elements/logRows';
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatSimTime } from '../sim/simTime';
import type { IdeState } from '../state/ideState';
import { vmRunsText, type VmRun } from '../state/vmRuns';
import type { IdeElement } from './element';
import { VmRunsPanel } from './VmRunsPanel';

interface GameLogPaneProps {
  readonly log: IdeState['gameLog'];
  readonly runs: readonly VmRun[];
  readonly gameState: GameState;
  readonly onCopy: (text: string) => void;
}

const vmFilterOf = (runs: readonly VmRun[]): readonly GameLogExtraFilter[] => [
  {
    value: 'pythonvm',
    label: 'PythonVM',
    content: <VmRunsPanel runs={runs} />,
    copyText: vmRunsText(runs),
  },
];

/** The Comms Log, over the test game: the same type filter and rows, in simulated time, plus the PythonVM runs. */
export function GameLogPane({ log, runs, gameState, onCopy }: GameLogPaneProps): IdeElement {
  const names = createLogNames(gameState.universeNodes, gameState.universeBodies);
  return (
    <div className="flex h-full min-h-0 flex-col p-2">
      <GameLogViewer
        transitions={log}
        names={names}
        formatTimestamp={formatSimTime}
        onCopy={onCopy}
        heading={null}
        fill
        extraFilters={vmFilterOf(runs)}
      />
    </div>
  );
}
