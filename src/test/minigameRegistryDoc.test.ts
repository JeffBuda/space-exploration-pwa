import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { renderRegistryMarkdown } from './minigameRegistryDoc';

describe('renderRegistryMarkdown', () => {
  const lander = MINIGAME_DEFS.MINING_PROBE_LANDER;
  const jammer = MINIGAME_DEFS.SIGNAL_JAMMER;
  const text = renderRegistryMarkdown([lander, jammer]);

  it('has a section per game, in the given order', () => {
    const headings = text.split('\n').filter((line) => line.startsWith('## '));
    expect(headings).toEqual(['## MINING_PROBE_LANDER', '## SIGNAL_JAMMER']);
  });

  it('lists the facts a designer looks for', () => {
    expect(text).toContain('- Triggers: LANE_AMBUSH');
    expect(text).toContain(`- Sim revision: ${String(jammer.simRevision)}`);
    expect(text).toContain(`- d100 assist: succeeds at ${String(jammer.assistThreshold)} or more`);
  });

  it('lists every parameter with its range and default', () => {
    for (const spec of lander.params) {
      expect(text).toContain(
        `| \`${spec.id}\` | ${spec.label} | ${spec.unit} | ${String(spec.min)} to ${String(spec.max)} | ${String(spec.default)} |`
      );
    }
  });

  it('says so when a game has no trigger', () => {
    const none = renderRegistryMarkdown([{ ...jammer, triggers: [] }]);
    expect(none).toContain('- Triggers: none (started from the debug tools)');
  });

  it('keeps a pipe in a cell from breaking the table', () => {
    const odd = {
      ...jammer,
      params: [{ ...jammer.params[0], effect: 'a | b' }],
    };
    expect(renderRegistryMarkdown([odd])).toContain('a \\| b |');
  });
});
