import { describe, expect, it } from 'vitest';
import { flourishReply, matchFlourish } from './chatFlourish';

describe('matchFlourish', () => {
  it.each([
    'give me a picture',
    'make me a picture',
    'make me a picture of this',
    'can you generate a picture of that',
    'Could you make me a picture of a nebula, please?',
    'please give me a picture of Sol!',
  ])('recognizes the picture request "%s"', (input) => {
    expect(matchFlourish(input)).toBe('picture');
  });

  it.each(['bad', 'bad robot', 'Bad Robot!', '  BAD.  '])(
    'recognizes "%s" as bad robot',
    (input) => {
      expect(matchFlourish(input)).toBe('bad_robot');
    }
  );

  it.each([
    'bad idea',
    'land on Kepler-186',
    'make me a route',
    'give me a status report',
    'show me a picture',
    'bad robot in the corner',
    '',
  ])('leaves "%s" to the normal command parser', (input) => {
    expect(matchFlourish(input)).toBeNull();
  });
});

describe('flourishReply', () => {
  it('answers a bad robot with the poop emoji alone', () => {
    expect(flourishReply('bad_robot', 0.42)).toBe('💩');
  });

  it('answers a picture request with a sure line and an emoji', () => {
    expect(flourishReply('picture', 0)).toMatch(/^Sure! Here it is \p{Extended_Pictographic}$/u);
  });

  it('maps the random number to a different emoji across the range', () => {
    const first = flourishReply('picture', 0);
    const last = flourishReply('picture', 0.999999);
    expect(last).not.toBe(first);
  });

  it('never picks past the end of the emoji list', () => {
    expect(flourishReply('picture', 1 - Number.EPSILON)).toMatch(/^Sure! Here it is \S+$/);
  });
});
