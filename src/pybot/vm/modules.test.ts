import { describe, expect, it } from 'vitest';
import { moduleMember } from './modules';

/**
 * Charter S2-5, the module members the VM reads (PB-049). `random` gives its seven functions as builtins by their
 * dotted names; `random.seed` is absent, so it cannot be read, and math keeps its own members.
 */
describe('random members resolve to their dotted builtin names', () => {
  it('gives random.shuffle as a builtin value', () => {
    expect(moduleMember('random', 'shuffle')).toEqual({ type: 'builtin', name: 'random.shuffle' });
  });

  it('has no seed member, since PyBot never seeds from a script (PB-049)', () => {
    expect(moduleMember('random', 'seed')).toBeUndefined();
  });

  it('leaves math members to the math module', () => {
    expect(moduleMember('math', 'pi')).toEqual({ type: 'float', value: Math.PI });
  });
});
