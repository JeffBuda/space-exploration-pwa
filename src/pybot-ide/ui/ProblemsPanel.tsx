import type { IdeProblem } from '../check/problems';
import type { IdeElement } from './element';

const LANGUAGE_DOCS_URL = '/space-exploration-pwa/pybot-docs/LANGUAGE/';
const LADDER_DOCS_URL = '/space-exploration-pwa/pybot-docs/LANGUAGE/#10-the-ladder-after-v1';

interface ProblemsPanelProps {
  readonly problems: readonly IdeProblem[];
}

function problemLink(problem: IdeProblem): { readonly href: string; readonly label: string } {
  if (problem.code.startsWith('unsupported.')) {
    return { href: LADDER_DOCS_URL, label: 'See the language ladder' };
  }
  return { href: LANGUAGE_DOCS_URL, label: 'Language rule' };
}

export function ProblemsPanel({ problems }: ProblemsPanelProps): IdeElement {
  if (problems.length === 0) {
    return <p className="px-3 py-2 text-sm">No problems. The script passes Check.</p>;
  }
  return (
    <ul className="flex flex-col gap-1 overflow-auto px-3 py-2 text-sm" aria-label="Problems">
      {problems.map((problem): IdeElement => {
        const link = problemLink(problem);
        return (
          <li
            key={`${problem.line}:${problem.col}:${problem.code}`}
            className="flex flex-wrap items-baseline gap-2"
          >
            <span>{`Line ${problem.line}, column ${problem.col}: ${problem.message}`}</span>
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="text-xs underline underline-offset-2"
            >
              {link.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
