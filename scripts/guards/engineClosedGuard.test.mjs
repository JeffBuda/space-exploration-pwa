import { describe, expect, it } from 'vitest';
import { engineClosedProblems, parseNameStatus } from './engineClosedGuard.mjs';

const NEWLINE = String.fromCharCode(10);
const TAB = String.fromCharCode(9);

describe('parseNameStatus', () => {
  it('reads the status letter and the last path of each row', () => {
    expect(parseNameStatus(['A\tsrc/a.ts', 'R100\tsrc/b.ts\tsrc/c.ts', ''].join(NEWLINE))).toEqual([
      { status: 'A', file: 'src/a.ts' },
      { status: 'R', file: 'src/c.ts' },
    ]);
  });
});

describe('engineClosedProblems', () => {
  const NEW_GAME = { status: 'A', file: 'src/minigames/probe/sim.ts' };

  it('passes a new game that leaves the engine alone', () => {
    const changes = [NEW_GAME, { status: 'M', file: 'src/minigames/index.ts' }];
    expect(engineClosedProblems(changes, ['signal-jammer'])).toEqual([]);
  });

  it('names each engine file a new game touches', () => {
    const changes = [NEW_GAME, { status: 'M', file: 'src/engine/gameStateMachine.ts' }];
    const problems = engineClosedProblems(changes, ['signal-jammer']);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('src/engine/gameStateMachine.ts');
    expect(problems[0]).toContain('probe');
  });

  it('allows the listed engine exceptions', () => {
    const changes = [NEW_GAME, { status: 'M', file: 'src/engine/minigames/minigame.types.ts' }];
    expect(engineClosedProblems(changes, [])).toEqual([]);
  });

  it('ignores engine edits when no game folder is new', () => {
    const changes = [
      { status: 'M', file: 'src/minigames/signal-jammer/sim.ts' },
      { status: 'M', file: 'src/engine/gameStateMachine.ts' },
    ];
    expect(engineClosedProblems(changes, ['signal-jammer'])).toEqual([]);
  });

  it('does not count kit, host or loose files as a new game', () => {
    const changes = [
      { status: 'A', file: 'src/minigames/kit/rng.ts' },
      { status: 'A', file: 'src/minigames/host/Host.tsx' },
      { status: 'A', file: 'src/minigames/ui.index.ts' },
      { status: 'M', file: 'src/engine/gameStateMachine.ts' },
    ];
    expect(engineClosedProblems(changes, [])).toEqual([]);
  });
});
