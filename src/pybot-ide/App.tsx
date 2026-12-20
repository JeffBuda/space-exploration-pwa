import { Suspense } from 'react';
import type { OpenedLibrary, ScriptShell } from './library/scriptStore';
import { IdeWorkspace } from './IdeWorkspace';
import type { IdeElement } from './ui/element';

export interface PyBotIdeProps {
  /** The library, opened by the shell. It resolves once; the IDE shows a loading line until then. */
  readonly opening: Promise<OpenedLibrary>;
  readonly shell: ScriptShell;
}

export function PyBotIde({ opening, shell }: PyBotIdeProps): IdeElement {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-3 text-sm">
          Opening your scripts…
        </p>
      }
    >
      <IdeWorkspace opening={opening} shell={shell} />
    </Suspense>
  );
}
