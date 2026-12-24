import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import {
  HACK_SETTLEMENT_LABELS,
  UNMAPPED_PORT,
  faultedHackBotCount,
  hackBotHoldText,
  hackBotPlaceLabel,
  hackBotWhereText,
} from './hackBotView';

const STATE = createInitialGameState('hack-bot-view');
const REVEALED = STATE.revealedNodeIds[0] ?? 'sol';
const HIDDEN = Object.keys(STATE.universeNodes).find((id) => !STATE.revealedNodeIds.includes(id));

describe('hackBotPlaceLabel', () => {
  it('names a port the ship has revealed', () => {
    expect(hackBotPlaceLabel(STATE, REVEALED)).toBe(STATE.universeNodes[REVEALED]?.name);
  });

  it('names nothing for a port the star map does not show', () => {
    expect(HIDDEN).toBeDefined();
    const label = hackBotPlaceLabel(STATE, HIDDEN ?? '');
    expect(label).toBe(UNMAPPED_PORT);
    expect(label).not.toContain(STATE.universeNodes[HIDDEN ?? '']?.name ?? '#');
  });
});

describe('freighter wording', () => {
  const place = (id: string) => `<${id}>`;

  it('says where a bot is: docked, or flying to the next port', () => {
    expect(hackBotWhereText({ nodeId: 'a', leg: null }, place)).toBe('Docked at <a>');
    expect(
      hackBotWhereText({ nodeId: 'a', leg: { toNodeId: 'b', arriveAtSeconds: 1 } }, place)
    ).toBe('Flying to <b>');
  });

  it('says what the hold carries', () => {
    expect(hackBotHoldText({ cargo: null })).toBe('Empty hold');
    expect(hackBotHoldText({ cargo: { symbol: 'Fe', qty: 12, costCredits: 1 } })).toBe(
      '12 Fe aboard'
    );
  });

  it('labels every settlement in the player’s words', () => {
    expect(Object.values(HACK_SETTLEMENT_LABELS)).toEqual([
      'Bot keeps it',
      'Skim profit',
      'My account',
    ]);
  });

  it('counts only hacked bots that are stopped on a fault', () => {
    expect(
      faultedHackBotCount([
        { hijacked: true, status: 'FAULT' },
        { hijacked: true, status: 'IDLE' },
        { hijacked: false, status: 'FAULT' },
        { hijacked: true, status: 'FAULT' },
      ])
    ).toBe(2);
    expect(faultedHackBotCount([])).toBe(0);
  });
});
