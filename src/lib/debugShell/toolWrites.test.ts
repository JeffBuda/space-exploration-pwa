import { afterEach, describe, expect, it } from 'vitest';
import { plugInDebugHost } from '@/lib/debugHostSlot';
import { fakeHost, play, replyOf, sector } from '@/test/debugShellFixtures';
import type { DebugHostData, SnapshotInfo } from './hostTypes';

afterEach(() => {
  plugInDebugHost(null);
});

const slot = (name: string, seed = 'abc'): SnapshotInfo => ({
  name,
  savedAtMs: 1_700_000_000_000,
  seed,
  elapsedSeconds: 100,
  credits: 5,
  bytes: 4096,
});

function withHost(overrides: Partial<DebugHostData> = {}): void {
  plugInDebugHost(() => fakeHost(overrides));
}

describe('debug new run seed', () => {
  it('asks first, because it erases the run', () => {
    const game = play(sector());
    const turn = game.say('debug new run seed Bug-4711');
    expect(turn.pending).toBe(true);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('ends the current run and starts a new one from seed “Bug-4711”');
  });

  it('starts the run from that seed once the player says yes, and marks it as a debug run', () => {
    const game = play(sector());
    game.say('debug new run seed Bug-4711');
    const turn = game.confirm();
    expect(game.state().originalSeed).toBe('Bug-4711');
    expect(game.state().debug.commandUsed).toBe(true);
    expect(turn.actions).toEqual([{ type: 'DEBUG_NEW_RUN', payload: { seed: 'Bug-4711' } }]);
    expect(turn.reply).toContain('Started a new run from seed “Bug-4711”.');
  });

  it('keeps nothing of the old run: credits, clock and holdings start over', () => {
    const game = play(sector({ credits: 77 }));
    game.say('dbg new run seed other');
    game.confirm();
    expect(game.state().credits).not.toBe(77);
    expect(game.state().elapsedSeconds).toBe(0);
  });

  it('is cancelled by no, and nothing changes', () => {
    const game = play(sector());
    game.say('debug new run seed other');
    const turn = game.cancel();
    expect(turn.actions).toEqual([]);
    expect(game.state().originalSeed).toBe('copilot-test');
  });

  it('reads other ways to say it, and keeps the seed as typed', () => {
    for (const line of [
      'debug new run with seed Case-Me',
      'debug new run Case-Me',
      'dbg create run seed Case-Me',
    ]) {
      const game = play(sector());
      expect(game.say(line).reply, line).toContain('seed “Case-Me”');
    }
  });

  it('says what is wrong with the seed', () => {
    expect(replyOf('debug new run')).toContain('Which seed?');
    expect(replyOf('debug new run seed two words')).toContain('one word');
    expect(replyOf(`debug new run seed ${'x'.repeat(65)}`)).toContain('at most 64 characters');
  });

  it('has to be the only step, because it asks first', () => {
    const turn = play(sector()).say('debug new run seed other then note');
    expect(turn.pending).toBe(false);
    expect(turn.reply).toContain('has to be the only step');
  });
});

describe('debug snapshot', () => {
  it('lists the slots, with the seed and clock each holds', () => {
    withHost({ snapshots: [slot('before'), slot('after', 'def')] });
    const reply = replyOf('debug snapshot');
    expect(reply).toContain('2 of 5 snapshot slots used');
    expect(reply).toContain(
      'before · saved 2023-11-14T22:13:20Z · slot=0 seed=abc clock=1m 40s kb=4'
    );
    expect(replyOf('debug snapshots ls')).toContain('after ·');
  });

  it('saves into a free slot at once and hands the host the save effect', () => {
    withHost();
    const turn = play(sector()).say('debug snapshot save Before Spawn');
    expect(turn.pending).toBe(false);
    expect(turn.hostEffect).toEqual({ kind: 'snapshot_save', name: 'before-spawn' });
    expect(turn.reply).toContain('Saving snapshot “before-spawn”');
  });

  it('asks before it overwrites a slot, then saves', () => {
    withHost({ snapshots: [slot('keep')] });
    const game = play(sector());
    const asked = game.say('debug snap save keep');
    expect(asked.pending).toBe(true);
    expect(asked.reply).toContain('already exists, and saving replaces it');
    expect(game.confirm().hostEffect).toEqual({ kind: 'snapshot_save', name: 'keep' });
  });

  it('refuses a sixth slot and says how to free one', () => {
    withHost({ snapshots: ['a', 'b', 'c', 'd', 'e'].map((name) => slot(name)) });
    expect(replyOf('debug snapshot save f')).toContain(
      'All 5 snapshot slots are used. Free one first: "debug snapshot rm <name>".'
    );
  });

  it('asks before it restores, warning that notes made since are lost', () => {
    withHost({ snapshots: [slot('before')] });
    const game = play(sector());
    const asked = game.say('debug snapshot load before');
    expect(asked.pending).toBe(true);
    expect(asked.reply).toContain('replaces the whole run, including notes made since');
    expect(asked.hostEffect).toBeUndefined();
    expect(game.confirm().hostEffect).toEqual({ kind: 'snapshot_load', name: 'before' });
  });

  it('finds a slot by the start of its name, and names the choices when it is not one', () => {
    withHost({ snapshots: [slot('before-spawn'), slot('before-skip'), slot('late')] });
    expect(replyOf('debug snapshot load lat')).toContain('Restoring “late”');
    expect(replyOf('debug snapshot load before')).toContain('could be before-spawn or before-skip');
    expect(replyOf('debug snapshot load nope')).toContain(
      'There is no snapshot called “nope”. The snapshots are: before-spawn, before-skip, late.'
    );
  });

  it('says so when there are no snapshots at all', () => {
    withHost();
    expect(replyOf('debug snapshot load x')).toContain('There are no snapshots yet.');
  });

  it('asks before it deletes a slot, then hands the host the remove effect', () => {
    withHost({ snapshots: [slot('old')] });
    const game = play(sector());
    expect(game.say('debug snapshot rm old').reply).toContain('This deletes snapshot “old”');
    expect(game.confirm().hostEffect).toEqual({ kind: 'snapshot_remove', name: 'old' });
  });

  it('reads other words for the same things', () => {
    withHost({ snapshots: [slot('old')] });
    for (const line of [
      'debug snapshot restore old',
      'debug snapshot open old',
      'debug snap revert old',
    ]) {
      expect(replyOf(line), line).toContain('replaces the whole run');
    }
    for (const line of ['debug snapshot delete old', 'debug snapshot remove old']) {
      expect(replyOf(line), line).toContain('This deletes snapshot');
    }
  });

  it('keeps a line that asks, or that has no result to carry on with, to one step', () => {
    withHost({ snapshots: [slot('before')] });
    expect(replyOf('debug snapshot load before then note')).toContain('has to be the only step');
    expect(replyOf('debug snapshot save fresh then copy')).toContain('no result to carry on with');
  });

  it('refuses a misspelt word on a line that changes the game, and reads one that only lists', () => {
    withHost({ snapshots: [slot('before')] });
    expect(replyOf('debug snapshto save x')).toContain('Did you mean “debug snapshot save x”?');
    expect(replyOf('debug snapshto ls')).toContain('I took “snapshto” to mean snapshot.');
  });

  it('says what a snapshot name is, and which words it understands', () => {
    withHost();
    expect(replyOf('debug snapshot save')).toContain('Which snapshot?');
    expect(replyOf('debug snapshot save a/b')).toContain('is not a snapshot name');
    expect(replyOf('debug snapshot frobnicate x')).toContain('I do not know “frobnicate”');
  });

  it('needs the app around the chat, where the slots live', () => {
    expect(replyOf('debug snapshot save x')).toContain('needs the app around the chat');
    expect(replyOf('debug snapshot')).toContain('needs the app around the chat');
  });
});
