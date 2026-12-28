import { describe, expect, it } from 'vitest';
import { applyFormatSpecifiers } from './consoleFormat';

const render = (value: unknown): string => JSON.stringify(value) ?? 'undefined';

describe('applyFormatSpecifiers', () => {
  it('fills %s, %d, %i, %f and the object specifiers in order, leaving extra values', () => {
    const result = applyFormatSpecifiers(
      ['%s=%d %i %f %o %O %j', 'n', '2.5', 7.9, '1.25', { a: 1 }, [1], { b: 2 }, 'rest'],
      render
    );
    expect(result).toEqual(['n=2.5 7 1.25 {"a":1} [1] {"b":2}', 'rest']);
  });

  it('drops %c styling, collapses %%, and keeps a specifier that has no value left', () => {
    expect(applyFormatSpecifiers(['%cHot%c 100%% %s %s', 'color:red', '', 'one'], render)).toEqual([
      'Hot 100% one %s',
    ]);
  });

  it('leaves a call alone when there is nothing to fill in or no template', () => {
    expect(applyFormatSpecifiers(['100%% sure'], render)).toEqual(['100%% sure']);
    const args = [42, '%s'];
    expect(applyFormatSpecifiers(args, render)).toBe(args);
  });

  it('shows NaN rather than coercing values that are not numbers', () => {
    const hostile = {
      valueOf: () => {
        throw new Error('no coercion');
      },
    };
    expect(applyFormatSpecifiers(['%d %i %f', hostile, Symbol('s'), null], render)).toEqual([
      'NaN NaN NaN',
    ]);
  });

  it('prints strings as they are for %s and renders anything else', () => {
    expect(applyFormatSpecifiers(['%s|%s|%s', 'text', 5, null], render)).toEqual(['text|5|null']);
  });
});
