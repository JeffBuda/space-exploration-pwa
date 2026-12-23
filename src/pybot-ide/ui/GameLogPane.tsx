import { GameLogViewer } from '@/components/elements/GameLogViewer';
import { createLogNames } from '@/components/elements/logRows';
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatSimTime } from '../sim/simTime';
import type { IdeState } from '../state/ideState';
import type { IdeElement } from './element';

interface GameLogPaneProps {
  readonly log: IdeState['gameLog'];
  readonly gameState: GameState;
  readonly onCopy: (text: string) => void;
}

/** The Comms Log, over the test game: the same type filter and rows, in simulated time. */
export function GameLogPane({ log, gameState, onCopy }: GameLogPaneProps): IdeElement {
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
      />
    </div>
  );
}
