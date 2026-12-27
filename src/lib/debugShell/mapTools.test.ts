import { describe, expect, it } from 'vitest';
import { bigUniverse, play, replyOf, sector } from '@/test/debugShellFixtures';

const START = bigUniverse();
const FAR = Object.values(START.universeNodes).at(-1);

const linesOf = (reply: string): string[] => reply.split('\n');

describe('debug path', () => {
  it('lists each lane of the shortest chain, with totals', () => {
    const lines = linesOf(replyOf(`debug path sol to ${FAR?.id ?? ''}`, START));
    expect(lines[0]).toMatch(/^Path Sol to .+: \d+ hops, [\d.]+ ly, \d+ energy, .+\.$/);
    expect(lines[1]).toMatch(/^\d+ legs:$/);
    expect(lines[2]).toContain('hop=1 from=sol');
    expect(lines.at(-1)).toContain(`to=${FAR?.id ?? ''}`);
  });

  it('starts from the ship when only one place is named', () => {
    expect(replyOf('debug path tesla', sector())).toContain('Path Sol to Tesla: 2 hops');
    expect(replyOf('debug route to tesla', sector())).toContain('Path Sol to Tesla');
  });

  it('accepts other joiners and a body for its system', () => {
    expect(replyOf('debug path kepler-186 -> tesla', sector())).toContain(
      'Path Kepler-186 to Tesla: 1 hop,'
    );
    expect(replyOf('debug path from sol and ghost', sector())).toContain(
      'Path Sol to Ghost: 3 hops'
    );
  });

  it('works on, then moves to, a leg', () => {
    const game = play(sector());
    const turn = game.say('debug path tesla then move 2');
    expect(turn.reply).toContain('Moved to Tesla');
    expect(game.state().currentLocationId).toBe('tesla');
  });

  it('says what is wrong with the ends', () => {
    expect(replyOf('debug path sol to sol', sector())).toContain('Both ends are Sol');
    expect(replyOf('debug path', sector())).toContain('Path from where to where?');
    expect(replyOf('debug path to nowhere-at-all', sector())).toContain(
      'No system or body matches'
    );
  });

  it('says so when the lanes do not join the two systems', () => {
    const cut = sector({
      universeEdges: sector().universeEdges.filter((edge) => edge.id !== 'e-tesla-ghost'),
    });
    expect(replyOf('debug path sol to ghost', cut)).toContain(
      'No chain of lanes joins Sol and Ghost'
    );
  });

  it('fixes a misspelt system and says so', () => {
    const reply = replyOf('debug path sol to keplr-186', sector());
    expect(reply).toContain('I took “keplr-186” to mean Kepler-186.');
    expect(reply).toContain('Path Sol to Kepler-186');
  });

  it('can be shaped and exported like any result', () => {
    const turn = play(sector()).say('debug path ghost then fields hop ly then copy');
    expect(turn.copyText).toContain('# debug path ghost then fields hop ly then copy');
    expect(turn.copyText).toContain('hop=3 ly=');
  });
});

describe('debug neighbors', () => {
  it('lists the systems one lane away, nearest first', () => {
    const lines = linesOf(replyOf('debug neighbors kepler-186', sector()));
    expect(lines[0]).toBe('Next to Kepler-186:');
    expect(lines[1]).toBe('2 neighbors:');
    expect(lines[2]).toContain(
      'sol · Sol · lane=e-sol-kepler ly=3 pirates=no charted=yes port=yes'
    );
    expect(lines[3]).toContain('tesla · Tesla · lane=e-kepler-tesla ly=4');
  });

  it("uses the ship's system when none is named, and takes other spellings", () => {
    expect(replyOf('debug neighbors', sector())).toContain('Next to Sol:');
    expect(replyOf('debug adjacent to tesla', sector())).toContain('Next to Tesla:');
    expect(replyOf('dbg neighbours of ghost', sector())).toContain('1 neighbor:');
  });

  it('shows what the player does not know yet', () => {
    expect(replyOf('debug neighbors ghost', sector())).toContain('tesla · Tesla');
    expect(replyOf('debug neighbors zzzzzz', sector())).toContain('No system or body matches');
  });

  it('moves to the first neighbor', () => {
    const game = play(sector());
    game.say('debug neighbors then move');
    expect(game.state().currentLocationId).toBe('kepler-186');
  });
});

describe('debug map', () => {
  it('prints the systems within two hops as an outline, with no symbols', () => {
    const lines = linesOf(replyOf('debug map', sector()));
    expect(lines.slice(0, 2)).toEqual(['Map around Sol, 2 hops:', '3 systems:']);
    expect(lines.slice(2)).toEqual([
      'sol (Sol): port, you are here',
      '  kepler-186 (Kepler-186): 3 ly from sol',
      '    tesla (Tesla): 4 ly from kepler-186',
    ]);
  });

  it('takes a centre and a hop count in several words', () => {
    expect(replyOf('debug map tesla within 1 hop', sector())).toContain(
      'Map around Tesla, 1 hop:\n3 systems'
    );
    expect(replyOf('debug map around ghost 3 hops', sector())).toContain(
      'Map around Ghost, 3 hops:'
    );
    expect(replyOf('debug chart three', sector())).toContain('Map around Sol, 3 hops:');
    expect(replyOf('debug map kepler-186', sector())).toContain('Map around Kepler-186, 2 hops:');
  });

  it('marks hidden systems and pirates on the lane', () => {
    const lines = linesOf(replyOf('debug map ghost', sector()));
    expect(lines.join('\n')).toContain('ghost (Ghost)');
    const raided = play(sector());
    raided.say('debug new pirate on e-kepler-tesla');
    expect(raided.say('debug map sol 2').reply).toContain('pirates on the lane');
  });

  it('reads the hop count from other words', () => {
    expect(replyOf('debug map depth 1', sector())).toContain('Map around Sol, 1 hop:');
    expect(replyOf('debug map within two hops of tesla', sector())).toContain(
      'Map around Tesla, 2 hops:'
    );
    expect(replyOf('debug map radius 3 around kepler-186', sector())).toContain(
      'Map around Kepler-186, 3 hops:'
    );
  });

  it('asks for one of several systems when a name fits more than one', () => {
    expect(replyOf('debug map mandel', START)).toContain('matches several places');
    expect(replyOf('debug neighbors mandel', START)).toContain('matches several places');
  });

  it('refuses a hop count outside 1 to 8', () => {
    expect(replyOf('debug map within 0 hops', sector())).toContain('1 to 8 hops');
    expect(replyOf('debug map 40', sector())).toContain('1 to 8 hops');
  });

  it('keeps its rows usable: move to a line, and export the outline', () => {
    const game = play(sector());
    const turn = game.say('debug map then move 3 then copy');
    expect(turn.reply).toContain('Moved to Tesla');
    const exported = play(sector()).say('debug map then copy').copyText ?? '';
    expect(exported).toContain('# debug map then copy');
    expect(exported).toContain('\n  kepler-186 (Kepler-186): 3 ly from sol\n');
  });

  it('pages a large map like any other result', () => {
    const game = play(START);
    const first = game.say('debug map 6');
    expect(first.reply).toContain('Say "more" for the next page.');
    expect(game.say('more').reply).toContain('Rows 16 to');
  });
});

describe('the map tools in help', () => {
  it('lists them in help', () => {
    expect(replyOf('debug help', sector())).toContain('Map: debug path');
    const tools = replyOf('debug help map', sector());
    expect(tools).toContain('debug reveal [<system> | all] [scanned]');
    expect(tools).toContain('debug check');
  });
});
