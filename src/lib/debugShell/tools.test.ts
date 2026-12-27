import { afterEach, describe, expect, it } from 'vitest';
import { plugInDebugHost } from '@/lib/debugHostSlot';
import { applyActions } from '@/lib/copilotPlanSupport';
import { fakeHost, play, replyOf, sector } from '@/test/debugShellFixtures';
import type { DebugHostData } from './hostTypes';

afterEach(() => {
  plugInDebugHost(null);
});

function withHost(overrides: Partial<DebugHostData> = {}): void {
  plugInDebugHost(() => fakeHost(overrides));
}

const linesOf = (reply: string): string[] => reply.split('\n');

describe('debug state', () => {
  it('peeks at one field of the live state', () => {
    expect(replyOf('debug state credits')).toContain('credits · 1000');
  });

  it('lists the top fields of the whole state, a page at a time', () => {
    const lines = linesOf(replyOf('debug state'));
    expect(lines[0]).toMatch(/^state has \d+ fields:$/);
    expect(lines.at(-1)).toContain('Say "more"');
  });

  it('walks into objects and lists, with dots, brackets or spaces', () => {
    const state = sector();
    const first = Object.keys(state.universeNodes)[0] ?? '';
    expect(replyOf(`debug state universeNodes.${first}`, state)).toContain('id · ');
    expect(replyOf('debug state universeEdges[0]', state)).toContain('sourceId');
    expect(replyOf('debug peek universeEdges 0', state)).toContain('sourceId');
    expect(replyOf('debug state universeEdges[-1]', state)).toContain('sourceId');
  });

  it('takes a near spelling of a field and says so', () => {
    const reply = replyOf('debug state credts');
    expect(reply).toContain('I took “credts” to mean credits.');
    expect(reply).toContain('credits · 1000');
  });

  it('says which fields exist when the path is wrong', () => {
    expect(replyOf('debug state nothing.here')).toContain('state has no field “nothing”. Fields: ');
    expect(replyOf('debug state credits.deeper')).toContain(
      'is a plain value with no fields under it'
    );
    expect(replyOf('debug state universeEdges[99]')).toContain('“99” is not one of them');
  });

  it('continues into note and copy like any other result', () => {
    const turn = play(sector()).say('debug state credits then copy');
    expect(turn.copyText).toContain('# debug state credits');
  });
});

describe('debug diff', () => {
  it('says there is nothing to compare before any command changed the game', () => {
    withHost();
    expect(replyOf('debug diff')).toContain('nothing to compare');
  });

  it('lists the fields the last command changed', () => {
    const before = sector();
    const after = applyActions(before, [{ type: 'DEBUG_SET_CREDITS', payload: { credits: 5 } }]);
    withHost({
      lastChange: { line: 'set credits 5', before, after, actions: ['DEBUG_SET_CREDITS'] },
    });
    const reply = replyOf('debug diff');
    expect(reply).toContain('“set credits 5” (DEBUG_SET_CREDITS) changed');
    expect(reply).toContain('credits · before=1000 after=5');
  });

  it('says so when the last command changed nothing', () => {
    const state = sector();
    withHost({ lastChange: { line: 'noop', before: state, after: state, actions: ['X'] } });
    expect(replyOf('debug changes')).toContain('changed nothing');
  });

  it('has nothing to compare where no app is plugged in', () => {
    expect(replyOf('debug diff')).toContain('nothing to compare');
  });
});

describe('debug log and audit', () => {
  it('lists the Debug log, newest page first, with each line labelled', () => {
    withHost();
    const reply = replyOf('debug log');
    expect(reply).toContain('Debug log, oldest first');
    expect(reply).toContain('#2 · ls systems -> LIST · at=15:00:01.002 label=StarBot');
  });

  it('keeps one category: voice, ui or starbot', () => {
    withHost();
    expect(replyOf('debug log voice')).toContain('1 line:');
    expect(replyOf('debug logs ui')).toContain('settled');
    expect(replyOf('debug audit')).toContain('ls systems -> LIST');
    expect(replyOf('debug audit')).not.toContain('settled');
  });

  it('lists the engine actions, with the phase each moved through', () => {
    withHost();
    const reply = replyOf('debug log actions');
    expect(reply).toContain('#2 · DEPART');
    expect(reply).toContain('phase=STAR_SYSTEM_HUB>IN_TRANSIT');
    expect(replyOf('debug log engine then grep mine')).toContain('MINE_START');
  });

  it('names the logs it knows when the word is wrong', () => {
    withHost();
    expect(replyOf('debug log nope')).toContain('“nope” is not a log.');
  });

  it('needs the app around the chat', () => {
    expect(replyOf('debug log')).toContain('needs the app around the chat');
  });
});

describe('debug seed, device and report', () => {
  it('shows the seed and where to start a run from another', () => {
    const reply = replyOf('debug seed');
    expect(reply).toContain('seed: copilot-test');
    expect(reply).toContain('debug new run seed <seed>');
    expect(replyOf('debug seed abc')).toContain('"debug new run seed abc"');
  });

  it('prints the device facts for a keyboard or safe-area bug', () => {
    withHost();
    const reply = replyOf('debug device');
    expect(reply).toContain('viewport: 393 x 659');
    expect(reply).toContain('safe area: top 59, right 0, bottom 34, left 0');
    expect(reply).toContain('keyboard: open');
    expect(reply).toContain('display mode: standalone (installed app)');
    expect(replyOf('debug viewport')).toContain('viewport: 393 x 659');
  });

  it('says so when the page cannot read the device', () => {
    withHost({ device: null });
    expect(replyOf('debug device')).toContain('needs the app around the chat');
  });

  it('bundles a paste-ready report with the run, device, actions, chat and log', () => {
    withHost();
    const turn = play(sector());
    turn.say('hello there');
    const reply = turn.say('debug report then copy');
    expect(reply.copyText).toContain('app: v9.9.9, seed copilot-test');
    expect(reply.copyText).toContain('--- device ---');
    expect(reply.copyText).toContain('--- last 20 actions ---');
    expect(reply.copyText).toContain('MINE_START');
    expect(reply.copyText).toContain('you: hello there');
    expect(reply.copyText).toContain('--- last 20 debug log lines ---');
  });
});
