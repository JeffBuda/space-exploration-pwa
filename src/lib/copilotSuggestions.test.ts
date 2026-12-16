import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { getSuggestedActions } from './copilotSuggestions';

const texts = (draft: string, pending = false): readonly string[] =>
  getSuggestedActions(undefined, { draft, pending }).map((suggestion) => suggestion.text);

const at =
  (state: GameState) =>
  (draft: string, pending = false): readonly string[] =>
    getSuggestedActions(state, { draft, pending }).map((suggestion) => suggestion.text);

const HUB = buildCopilotState();
const MARKET = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET', cargo: { Fe: 5 } });
const LANDED = buildCopilotState({
  gamePhase: 'LANDED_MINING',
  selectedBodyId: 'sol-earth',
  scannedBodyIds: ['sol-earth'],
});

describe('copilotSuggestions without a state (standalone stories)', () => {
  it('offers read-only starters for an empty draft', () => {
    expect(texts('')).toEqual(['status', 'where', 'cargo', 'what should I do next', 'help']);
    expect(texts('  ')).toEqual(texts(''));
  });

  it('offers only universally valid reads for a typed prefix', () => {
    expect(texts('buy')).toEqual([]);
    expect(texts('statu')).toEqual(['status']);
    expect(texts('what can i s')).toEqual(['what can i say']);
  });
});

describe('copilotSuggestions', () => {
  it('offers only yes/no while a proposal is pending', () => {
    expect(texts('', true)).toEqual(['yes', 'no']);
    expect(at(HUB)('', true)).toEqual(['yes', 'no']);
    expect(texts('y', true)).toEqual(['yes']);
    expect(texts('yes', true)).toEqual([]);
    expect(texts('sel', true)).toEqual([]);
  });

  it('matches case-insensitively and trims the draft', () => {
    expect(at(HUB)('  SEL')).toEqual(at(HUB)('sel'));
  });

  it('marks placeholder phrases as completions and plain commands as one-tap sends', () => {
    const [completion] = getSuggestedActions(HUB, { draft: 'select', pending: false });
    expect(completion).toEqual({ text: 'select <system>', completion: true });
    expect(getSuggestedActions(HUB, { draft: 'statu', pending: false })).toEqual([
      { text: 'status', completion: false },
    ]);
  });

  it('hides suggestions once the draft is complete or is free text', () => {
    expect(at(HUB)('status')).toEqual([]);
    expect(at(HUB)('select kepler')).toEqual([]);
    expect(at(HUB)('xyzzy')).toEqual([]);
  });

  it('caps the strip at eight suggestions, shortest first', () => {
    const suggestions = getSuggestedActions(HUB, { draft: 's', pending: false });
    expect(suggestions.length).toBeLessThanOrEqual(8);
    const lengths = suggestions.map((suggestion) => suggestion.text.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });
});

describe('phase-valid suggestions', () => {
  it('leads an empty draft with the exits that really run here, then the universal reads', () => {
    // Fixture hub: Sol has a spaceport, is scanned, no route is plotted, tanks full —
    // so `wait` (listed by the exits) is planner-blocked and not offered.
    expect(at(HUB)('')).toEqual([
      'port',
      'status',
      'where',
      'cargo',
      'what should I do next',
      'help',
    ]);
    const tired = buildCopilotState({ currentEnergy: 10 });
    expect(at(tired)('')).toContain('wait');
    const unscanned = buildCopilotState({ scannedSystemIds: ['kepler-186'] });
    expect(at(unscanned)('')).toContain('scan');
    expect(at(HUB)('')).not.toContain('scan');
  });

  it('offers trading completions only at the market, and sell only what is held', () => {
    expect(at(HUB)('buy')).toEqual([]);
    expect(at(MARKET)('buy')).toContain('buy 3 <element>');
    expect(at(MARKET)('sell')).toEqual(['sell 3 <element>']);
    const emptyHold = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
    expect(at(emptyHold)('sell')).toEqual([]);
    expect(at(emptyHold)('buy')).toContain('buy 3 <element>');
  });

  it('offers mining on the surface and nothing market-shaped there', () => {
    expect(at(LANDED)('mine')).toEqual(['mine <element>']);
    expect(at(LANDED)('buy')).toEqual([]);
    expect(at(LANDED)('takeof')).toEqual(['takeoff']);
    expect(at(HUB)('mine')).toEqual([]);
    expect(at(HUB)('land')).toEqual([]);
  });

  it('offers warp only with a plotted, affordable route', () => {
    expect(at(HUB)('war')).toEqual([]);
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(at(routed)('war')).toEqual(['warp']);
    const poor = buildCopilotState({ activeRoute: ['kepler-186'], currentEnergy: 0 });
    expect(at(poor)('war')).toEqual([]);
  });

  it('offers end-game exits only at the end game', () => {
    const ended = buildCopilotState({ gamePhase: 'END_GAME' });
    expect(at(ended)('')).toEqual(expect.arrayContaining(['continue endless', 'new run']));
    expect(at(ended)('war')).toEqual([]);
    expect(at(HUB)('continue endless')).toEqual([]);
  });

  it('never offers a probe launch the hold cannot support', () => {
    expect(at(HUB)('probe')).toEqual(['probes']);
    expect(at(MARKET)('probe')).toEqual(['probes']);
  });

  it('offers the help aliases, which the planner answers everywhere', () => {
    expect(at(HUB)('what can i s')).toEqual(['what can i say']);
    expect(at(HUB)('show e')).toEqual(['show examples']);
    expect(at(HUB)('how do i use s')).toEqual(['how do i use starbot']);
    expect(at(LANDED)('show e')).toEqual(['show examples']);
  });

  it('offers the concrete exit phrases copilotExits derives for this phase', () => {
    const orbiting = buildCopilotState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
    });
    expect(at(orbiting)('')).toContain('back');
    expect(at(orbiting)('lan')).toEqual(['land']);
    expect(at(HUB)('back')).toEqual([]);
  });
});

describe('fog of war in suggestions', () => {
  it('offers no system completion when no other system is charted', () => {
    const alone = buildCopilotState({ revealedNodeIds: ['sol'] });
    expect(at(alone)('sel')).toEqual([]);
    expect(at(alone)('tell')).toEqual([]);
    expect(at(HUB)('sel')).toEqual(['select <system>']);
  });

  it('offers no body completion in an unscanned system', () => {
    const unscanned = buildCopilotState({ scannedSystemIds: ['kepler-186'], scannedBodyIds: [] });
    expect(at(unscanned)('orbit')).toEqual([]);
    expect(at(HUB)('orbit')).toEqual(['orbit <body>']);
  });

  it('never names an unrevealed system in any suggestion', () => {
    for (const draft of ['', 's', 'sel', 'tell', 'go', 'w']) {
      for (const suggestion of at(HUB)(draft)) {
        expect(suggestion, draft).not.toContain('Ghost');
      }
    }
  });
});
