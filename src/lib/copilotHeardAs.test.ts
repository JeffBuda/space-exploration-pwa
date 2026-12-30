/**
 * Sound-alike matching: a short spoken word the recogniser got wrong is read as the one phrase
 * it sounds like, among only the phrases offered. Anything that does not sound close is left.
 */
import { describe, expect, it } from 'vitest';
import { closestBySound, skeletonDistance, soundSkeleton } from './copilotHeardAs';

const HUB = ['scan', 'port', 'warp', 'save route', 'status', 'where', 'help'];

describe('soundSkeleton', () => {
  it.each([
    ['port', 'PRT'],
    ['court', 'KRT'],
    ['poured', 'PRT'],
    ['ports', 'PRT'],
    ['scan', 'SKN'],
    ['scam', 'SKN'],
    ['status', 'STT'],
    ['stats', 'STT'],
    ['phone', 'FN'],
    ['knight', 'NT'],
    ['whale', 'WL'],
    ['help', 'HLP'],
    ['orbit', 'ARPT'],
  ])('hears "%s" as %s', (word, skeleton) => {
    expect(soundSkeleton(word)).toBe(skeleton);
  });
});

describe('skeletonDistance', () => {
  it('costs half an edit to swap two sounds that are made alike', () => {
    expect(skeletonDistance('KRT', 'PRT')).toBe(0.5);
    expect(skeletonDistance('WRP', 'WRF')).toBe(0.5);
  });

  it('costs a whole edit for any other change', () => {
    expect(skeletonDistance('PRT', 'PRN')).toBe(1);
    expect(skeletonDistance('PRT', 'PR')).toBe(1);
    expect(skeletonDistance('PRT', 'PRT')).toBe(0);
  });
});

describe('closestBySound', () => {
  it.each([
    ['Court.', 'port'],
    ['poured', 'port'],
    ['ports', 'port'],
    ['fort', 'port'],
    ['scam', 'scan'],
    ['held', 'help'],
    ['wharf', 'warp'],
    ['stats', 'status'],
    ['save rout', 'save route'],
    ['wear', 'where'],
  ])('hears "%s" as "%s"', (heard, phrase) => {
    expect(closestBySound(heard, HUB)).toBe(phrase);
  });

  it.each(['Peace.', 'banana', 'hello there', 'mark', 'water', 'what time is it today'])(
    'does not guess for "%s"',
    (heard) => {
      expect(closestBySound(heard, HUB)).toBeNull();
    }
  );

  it('never reads a phrase that is already on offer as a mishearing', () => {
    expect(closestBySound('port', HUB)).toBeNull();
  });

  it('prefers the earlier candidate when two sound equally close', () => {
    expect(closestBySound('scam', ['scan', 'skin'])).toBe('scan');
    expect(closestBySound('scam', ['skin', 'scan'])).toBe('skin');
  });

  it('has nothing to say when no phrase is offered', () => {
    expect(closestBySound('court', [])).toBeNull();
  });
});
