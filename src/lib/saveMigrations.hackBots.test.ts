import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { seededTestBot } from '@/test/hackBotFixtures';
import { withHackBotDefaults } from './saveMigrations.hackBots';

const STATE = createInitialGameState('hack-migration-seed');
const NOTE = { id: 'note-1', title: 't', body: 'b', createdAtMs: 1, updatedAtMs: 1 };

function withoutHackFields(): Record<string, unknown> {
  const { hackBots: _bots, notesDocs: _notes, ...rest } = STATE;
  return rest;
}

function botsOf(state: unknown): unknown {
  return (state as { hackBots: unknown }).hackBots;
}

describe('withHackBotDefaults', () => {
  it('passes a non-record through untouched', () => {
    expect(withHackBotDefaults(null)).toBeNull();
    expect(withHackBotDefaults('save')).toBe('save');
  });

  it('seeds the freighters of the save’s own seed when it has none', () => {
    const migrated = withHackBotDefaults(withoutHackFields());
    expect(botsOf(migrated)).toEqual(STATE.hackBots);
    expect((botsOf(migrated) as readonly unknown[]).length).toBeGreaterThan(0);
  });

  it('does not seed again when the save already holds a list, even an empty one', () => {
    expect(botsOf(withHackBotDefaults({ ...withoutHackFields(), hackBots: [] }))).toEqual([]);
  });

  it('keeps only the well-formed bots of a saved list', () => {
    const good = seededTestBot();
    const migrated = withHackBotDefaults({ ...withoutHackFields(), hackBots: [good, 'junk'] });
    expect(botsOf(migrated)).toEqual([good]);
  });

  it.each([
    ['a missing seed', { originalSeed: undefined }],
    ['unreadable nodes', { universeNodes: 'nodes' }],
    ['unreadable lanes', { universeEdges: [{ id: 1 }] }],
  ])('seeds nothing for %s', (_label, damage) => {
    expect(botsOf(withHackBotDefaults({ ...withoutHackFields(), ...damage }))).toEqual([]);
  });

  it('reads missing, damaged and saved notes', () => {
    const notesOf = (value: unknown): unknown =>
      (withHackBotDefaults({ ...withoutHackFields(), notesDocs: value }) as { notesDocs: unknown })
        .notesDocs;
    expect(notesOf(undefined)).toEqual([]);
    expect(notesOf([NOTE, 'junk'])).toEqual([NOTE]);
  });
});
