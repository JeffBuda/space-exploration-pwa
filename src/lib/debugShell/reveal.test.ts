import { describe, expect, it } from 'vitest';
import { bigUniverse, play, sector } from '@/test/debugShellFixtures';

const START = bigUniverse();
const HIDDEN = Object.values(START.universeNodes).find(
  (node) => !START.revealedNodeIds.includes(node.id)
);

describe('debug reveal', () => {
  it('puts a hidden system on the map and marks the run', () => {
    const game = play(START);
    const turn = game.say(`debug reveal ${HIDDEN?.id ?? ''}`);
    expect(turn.reply).toBe(
      `Revealed ${HIDDEN?.name ?? ''}. This run is now marked as using debug commands.`
    );
    expect(turn.actions).toEqual([
      { type: 'DEBUG_REVEAL', payload: { systemIds: [HIDDEN?.id], scan: false } },
    ]);
    expect(game.state().revealedNodeIds).toContain(HIDDEN?.id);
    expect(game.state().scannedSystemIds).not.toContain(HIDDEN?.id);
  });

  it('scans a system, which also shows the systems beside it', () => {
    const game = play(START);
    const turn = game.say(`debug reveal ${HIDDEN?.name ?? ''} scanned`);
    expect(turn.reply).toMatch(/^Scanned .*\. \d+ systems? newly on the map\./);
    expect(game.state().scannedSystemIds).toContain(HIDDEN?.id);
  });

  it('says so when nothing would change', () => {
    const game = play(START);
    game.say(`debug reveal ${HIDDEN?.id ?? ''}`);
    const again = game.say(`debug reveal ${HIDDEN?.id ?? ''}`);
    expect(again.reply).toBe('Already on the map. Nothing was changed.');
    expect(again.actions).toEqual([]);
    game.say('debug reveal all scanned');
    expect(game.say('debug reveal all scanned').reply).toBe(
      'Already scanned. Nothing was changed.'
    );
  });

  it('reveals the whole sector, or scans all of it', () => {
    const shown = play(START);
    expect(shown.say('debug reveal all').reply).toMatch(/^Revealed \d+ systems\./);
    expect(shown.state().revealedNodeIds).toHaveLength(Object.keys(START.universeNodes).length);
    const scanned = play(START);
    expect(scanned.say('debug reveal everything scanned').reply).toMatch(/^Scanned \d+ systems\./);
    expect(scanned.state().scannedSystemIds).toHaveLength(Object.keys(START.universeNodes).length);
  });

  it("reveals the ship's own system when none is named, and has nothing to do there", () => {
    expect(play(START).say('debug reveal').reply).toBe('Already on the map. Nothing was changed.');
    const lost = play(sector({ revealedNodeIds: [], currentLocationId: 'sol' }));
    expect(lost.say('debug reveal').reply).toContain('Revealed Sol');
  });

  it('refuses a misspelt system instead of guessing, because it changes the game', () => {
    const turn = play(START).say(`debug reveal ${HIDDEN?.name.slice(0, -1) ?? ''}x`);
    expect(turn.actions).toEqual([]);
  });

  it('refuses a corrected word and says what it would run', () => {
    const turn = play(sector()).say('debug reveal gost');
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('Did you mean “debug reveal Ghost”');
  });

  it('answers a system that does not exist', () => {
    expect(play(START).say('debug reveal zzzzzz').reply).toContain('No system or body matches');
  });

  it('can be followed by a step on the revealed system', () => {
    const game = play(sector());
    const turn = game.say('debug reveal ghost then move');
    expect(turn.reply).toContain('Revealed Ghost');
    expect(game.state().currentLocationId).toBe('ghost');
  });
});
