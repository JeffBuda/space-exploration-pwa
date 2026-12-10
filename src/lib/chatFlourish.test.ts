import { describe, expect, it } from 'vitest';
import { flourishReply, matchFlourish } from './chatFlourish';

describe('matchFlourish', () => {
  describe('bad robot', () => {
    it.each(['bad', 'bad robot', 'Bad Robot!', '  BAD.  ', 'bad robot.', 'bAd RoBoT'])(
      'recognizes "%s" as bad_robot',
      (input) => {
        expect(matchFlourish(input)).toBe('bad_robot');
      }
    );
  });

  describe('picture', () => {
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
  });

  describe('echo', () => {
    it.each([
      'echo hello',
      'repeat hello',
      'say again hello',
      'say hello',
      'say umm',
      'Echo Hello World',
      'REPEAT the coordinates',
      'say again  plot course',
      'say umm please',
      'echo proceed to warp',
    ])('recognizes "%s" as echo', (input) => {
      expect(matchFlourish(input)).toBe('echo');
    });

    it.each([
      'echo',
      'repeat',
      'say',
      'say again',
      'bad',
      'bad robot',
      'give me a picture',
      'mine iron',
      'dock',
      '',
    ])('leaves "%s" to the normal command parser or another flourish', (input) => {
      expect(matchFlourish(input)).not.toBe('echo');
    });
  });

  it('keeps bad robot and picture ahead of echo', () => {
    expect(matchFlourish('bad')).toBe('bad_robot');
    expect(matchFlourish('give me a picture')).toBe('picture');
    expect(matchFlourish('echo bad')).toBe('echo');
    expect(matchFlourish('repeat bad robot')).toBe('echo');
    expect(matchFlourish('say again bad')).toBe('echo');
  });
});

describe('flourishReply', () => {
  it('answers a bad robot with the poop emoji alone', () => {
    expect(flourishReply('bad_robot', 0.42, 'bad robot')).toBe('💩');
  });

  it('answers a picture request with a sure line and an emoji', () => {
    expect(flourishReply('picture', 0, 'give me a picture')).toMatch(
      /^Sure! Here it is \p{Extended_Pictographic}$/u
    );
  });

  it('maps the random number to a different emoji across the range', () => {
    const first = flourishReply('picture', 0, 'give me a picture');
    const last = flourishReply('picture', 0.999999, 'give me a picture');
    expect(last).not.toBe(first);
  });

  it('never picks past the end of the emoji list', () => {
    expect(flourishReply('picture', 1 - Number.EPSILON, 'give me a picture')).toMatch(
      /^Sure! Here it is \S+$/
    );
  });

  it.each([
    ['echo hello', 'hello'],
    ['repeat hello there', 'hello there'],
    ['say again the coordinates', 'the coordinates'],
    ['say umm', 'umm'],
    ['Echo Hello World', 'Hello World'],
    ['REPEAT the coordinates', 'the coordinates'],
    ['say again  plot course', 'plot course'],
  ])('echoes "%s" back as "%s"', (input, expected) => {
    expect(flourishReply('echo', 0.42, input)).toBe(expected);
  });

  it('echoes the player text without touching the random draw', () => {
    expect(flourishReply('echo', 0, 'say again proceed to warp')).toBe('proceed to warp');
    expect(flourishReply('echo', 0.99, 'say again proceed to warp')).toBe('proceed to warp');
  });
});
