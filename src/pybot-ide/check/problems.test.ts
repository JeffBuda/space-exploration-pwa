import { describe, expect, it } from 'vitest';
import { STARTER_SOURCE } from '../samples/starter';
import { problemsOf } from './problems';

describe('problemsOf (what Check reports to the IDE)', () => {
  it('reports nothing for a valid script', () => {
    expect(problemsOf(STARTER_SOURCE)).toEqual([]);
  });

  it('reports a script with no main at the top of the file with its code and message', () => {
    const problems = problemsOf('x = 1\n');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ code: 'main.missing', line: 1, col: 1 });
    expect(problems[0]?.message.length).toBeGreaterThan(0);
  });

  it('lists several refusals in source order', () => {
    const source = 'def main():\n    a = lambda: 1\n    b = lambda: 2\n';
    const lines = problemsOf(source).map((problem) => problem.line);
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
    expect(lines.length).toBeGreaterThanOrEqual(2);
  });

  it('reports only the parse error when the script does not parse', () => {
    expect(problemsOf('def main(:\n    return 1\n')).toHaveLength(1);
  });
});
