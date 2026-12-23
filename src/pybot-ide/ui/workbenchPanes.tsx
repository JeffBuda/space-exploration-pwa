import type { IdeProblem } from '../check/problems';
import { EditorColumn } from './EditorColumn';
import { IdePane } from './IdePane';
import type { PanelProps } from './panelProps';
import { ReferencePanel } from './ReferencePanel';
import type { SplitPane } from './SplitGroup';
import {
  CheckPane,
  ConsolePane,
  EngineTruthPane,
  LogPane,
  MemoryPane,
  ScriptViewPane,
} from './workbenchParts';

/** The editor beside the two views of the test game: what the script sees, and the engine truth. */
export function topPanes(props: PanelProps): readonly SplitPane[] {
  return [
    { id: 'editor', weight: 5.5, node: <EditorColumn {...props} /> },
    { id: 'scriptView', weight: 2.2, node: <ScriptViewPane {...props} /> },
    { id: 'engineTruth', weight: 2.3, node: <EngineTruthPane {...props} /> },
  ];
}

/** What the last run produced: Check, Console, Memory and the game Log; the Reference joins when it is switched on. */
export function bottomPanes(
  props: PanelProps,
  problems: readonly IdeProblem[]
): readonly SplitPane[] {
  const panes: readonly SplitPane[] = [
    { id: 'check', weight: 2, node: <CheckPane problems={problems} /> },
    { id: 'console', weight: 2.4, node: <ConsolePane {...props} /> },
    { id: 'memory', weight: 1.6, node: <MemoryPane {...props} /> },
    { id: 'log', weight: 3, node: <LogPane {...props} /> },
  ];
  const reference: SplitPane = {
    id: 'reference',
    weight: 3,
    node: (
      <IdePane id="reference">
        <ReferencePanel />
      </IdePane>
    ),
  };
  return props.state.referenceOpen ? [...panes, reference] : panes;
}
