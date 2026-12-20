import { useReducer } from 'react';
import { problemsOf } from './check/problems';
import { CodeEditor } from './editor/CodeEditor';
import { ideReducer, initialIdeState } from './state/ideState';
import type { IdeElement } from './ui/element';
import { IdeHeader } from './ui/IdeHeader';
import { ProblemsPanel } from './ui/ProblemsPanel';

export function PyBotIde(): IdeElement {
  const [state, dispatch] = useReducer(ideReducer, initialIdeState);
  const problems = problemsOf(state.source);
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <IdeHeader problemCount={problems.length} onStarter={() => dispatch({ type: 'reset' })} />
      <main className="flex flex-1 flex-col gap-2 p-3 md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <CodeEditor
            key={state.revision}
            initialSource={state.source}
            onEdit={(source) => dispatch({ type: 'edited', source })}
          />
        </div>
        <section className="md:w-80" aria-label="Check">
          <ProblemsPanel problems={problems} />
        </section>
      </main>
    </div>
  );
}
