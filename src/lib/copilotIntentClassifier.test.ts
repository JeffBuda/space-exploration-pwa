/**
 * Ranked intent classification: candidate scoring, thresholds, speech-act gating,
 * ambiguity and phase compatibility.
 */
import { describe, it, expect } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { normalizeCopilotInput } from './copilotNormalization';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { classifyCopilotIntent, type IntentClassification } from './copilotIntentClassifier';
import type { GameState } from '@/engine/gameStateMachine.types';

function classify(text: string, state: GameState = buildCopilotState()): IntentClassification {
  const normalized = normalizeCopilotInput(text);
  const extracted = extractCopilotEntities(normalized.normalized, state);
  return classifyCopilotIntent(normalized, extracted, state);
}

describe('matched intents', () => {
  it('matches a status check by alias and example', () => {
    const result = classify('status');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('check_status');
    expect(result.selected?.score).toBeGreaterThanOrEqual(40);
  });

  it('matches warp by alias and phase', () => {
    const result = classify('warp');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('engage_warp');
  });

  it('matches a scan by alias', () => {
    const result = classify('scan the system');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('scan_current_area');
  });

  it('resolves a required entity before matching a navigation intent', () => {
    const result = classify('go to kepler-186');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('navigate_to');
    expect(result.selected?.reasons).toContain('resolved_required_entity');
  });

  it('matches a polite destination request through its example pattern', () => {
    const result = classify('Can you take me to Kepler-186?');
    expect(result.selected?.intentId).toBe('navigate_to');
  });

  it('prefers the inspect intent for "tell me about" a known system', () => {
    const result = classify('tell me about Tesla');
    expect(result.selected?.intentId).toBe('inspect_location');
  });

  it('matches a purchase with element and quantity entities', () => {
    const result = classify('buy 3 iron');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('buy_resource');
  });
});

describe('unsafe speech acts select only read-only intents', () => {
  it.each(['Can I scan?', 'Should I scan?', 'scan?'])(
    '%s is a question with no mutation',
    (text) => {
      const result = classify(text);
      expect(result.reason).toBe('unsafe_speech_act');
      expect(result.selected).toBeNull();
    }
  );

  it.each(["don't scan", 'Do not scan.', 'never scan'])('%s is negated', (text) => {
    const result = classify(text);
    expect(result.reason).toBe('unsafe_speech_act');
    expect(result.selected).toBeNull();
  });

  it("'If we scan, what happens?' is conditional", () => {
    const result = classify('If we scan, what happens?');
    expect(result.reason).toBe('unsafe_speech_act');
    expect(result.selected).toBeNull();
  });

  it("'Maybe we should scan' is a suggestion against a mutating intent", () => {
    const result = classify('Maybe we should scan');
    expect(result.selected).toBeNull();
    expect(result.reason).toBe('unsafe_speech_act');
  });

  it('a question about a destination is not a navigation', () => {
    const result = classify('Can we go to Kepler-186?');
    expect(result.selected).toBeNull();
    expect(result.reason).toBe('unsafe_speech_act');
  });

  it('a question containing a purchase verb stays read-only', () => {
    const result = classify('Do I have enough credits to buy probes?');
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('check_probes');
  });

  it('an embedded question about buying stays read-only', () => {
    const result = classify('I want to know whether I can afford to buy more probes.');
    expect(result.selected?.intentId).toBe('check_probes');
    expect(result.candidates.every((c) => c.intentId !== 'buy_probes')).toBe(true);
  });

  it('never returns a mutating intent as a candidate for a question', () => {
    const result = classify('Can I scan?');
    expect(result.candidates).toEqual([]);
  });
});

describe('thresholds', () => {
  it('returns low confidence for an alias with no example or entity support', () => {
    const result = classify('where');
    expect(result.reason).toBe('low_confidence');
    expect(result.selected).toBeNull();
  });

  it('does not select a probe launch that names no tier or heading', () => {
    const result = classify('probe');
    expect(result.selected).toBeNull();
    expect(result.candidates.map((c) => c.intentId)).not.toContain('launch_probe');
  });

  it('returns no match for gibberish', () => {
    const result = classify('xyzzy frobnicate');
    expect(result.reason).toBe('no_match');
    expect(result.selected).toBeNull();
  });
});

describe('missing required entities', () => {
  it('is not a candidate when the utterance names no element', () => {
    const result = classify('buy');
    expect(result.candidates.map((c) => c.intentId)).not.toContain('buy_resource');
    expect(result.selected).toBeNull();
  });

  it('is not a candidate when the destination is not a known system', () => {
    const result = classify('go to Ghost');
    expect(result.candidates.map((c) => c.intentId)).not.toContain('navigate_to');
  });
});

describe('ambiguity', () => {
  it('refuses to pick between two equally-scoring intents', () => {
    const result = classify('status goals');
    expect(result.reason).toBe('ambiguous');
    expect(result.selected).toBeNull();
    expect(result.clarification).toBe('Did you mean to check objectives or check status?');
    expect(result.candidates[0].score).toBe(result.candidates[1].score);
  });
});

describe('phase compatibility', () => {
  it('adds a compatible phase bonus to the score', () => {
    const result = classify('warp');
    expect(result.reason).toBe('matched');
    expect(result.selected?.reasons).toContain('compatible_phase');
  });

  it('does not add the phase bonus in an incompatible phase', () => {
    const hub = classify('warp', buildCopilotState({ gamePhase: 'STAR_SYSTEM_HUB' }));
    const landed = classify('warp', buildCopilotState({ gamePhase: 'LANDED_MINING' }));
    expect(hub.selected?.score).toBeGreaterThan(landed.selected?.score ?? 0);
  });
});

describe('typo-tolerant phrase matching (US-CP-04)', () => {
  it("ranks a typo'd status as a fuzzy candidate below the exact word's score", () => {
    const fuzzy = classify('stauts');
    const candidate = fuzzy.candidates.find((c) => c.intentId === 'check_status');
    expect(candidate?.reasons).toContain('known_alias_fuzzy');
    expect(candidate?.reasons).toContain('example_pattern_fuzzy');
    expect(candidate?.score).toBeLessThan(classify('status').selected?.score ?? Infinity);
    // Below the selection bar on its own; the parser's verb fallback still reads it.
    expect(fuzzy.selected).toBeNull();
  });

  it("selects a mutating intent through a typo'd verb in its phase", () => {
    const result = classify('landd', buildCopilotState({ gamePhase: 'ORBITING_BODY' }));
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('land_on_body');
    expect(result.selected?.reasons).toContain('known_alias_fuzzy');
  });

  it("never lets a typo'd verb override a negation", () => {
    const result = classify("don't landd", buildCopilotState({ gamePhase: 'ORBITING_BODY' }));
    expect(result.reason).toBe('unsafe_speech_act');
    expect(result.selected).toBeNull();
  });
});

describe('classification is deterministic', () => {
  it('returns the same classification for the same input', () => {
    expect(classify('status')).toEqual(classify('status'));
  });
});

describe('score ties resolved by a whole-utterance example', () => {
  it('selects undock over warp for "depart spaceport" in a docked phase', () => {
    const result = classify(
      'depart spaceport',
      buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' })
    );
    expect(result.reason).toBe('matched');
    expect(result.selected?.intentId).toBe('undock_spaceport');
  });

  it('keeps genuine ambiguity ambiguous when no example covers the utterance', () => {
    const result = classify('check status or cargo');
    expect(result.reason).toBe('ambiguous');
    expect(result.selected).toBeNull();
  });
});
