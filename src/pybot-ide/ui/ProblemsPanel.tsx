import type { IdeProblem } from '../check/problems';
import type { IdeElement } from './element';

interface ProblemsPanelProps {
  readonly problems: readonly IdeProblem[];
}

export function ProblemsPanel({ problems }: ProblemsPanelProps): IdeElement {
  if (problems.length === 0) {
    return <p className="px-3 py-2 text-sm">No problems. The script passes Check.</p>;
  }
  return (
    <ul className="flex flex-col gap-1 overflow-auto px-3 py-2 text-sm" aria-label="Problems">
      {problems.map((problem): IdeElement => (
        <li key={`${problem.line}:${problem.col}:${problem.code}`}>
          {`Line ${problem.line}, column ${problem.col}: ${problem.message}`}
        </li>
      ))}
    </ul>
  );
}
