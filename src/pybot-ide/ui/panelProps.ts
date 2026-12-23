import type { IdeCommands } from '../state/ideCommands';
import type { IdeState } from '../state/ideState';

/** What a workbench panel reads and what it may do. */
export interface PanelProps {
  readonly state: IdeState;
  readonly commands: IdeCommands;
}
