import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('keeps a type-role size next to a text colour', () => {
    expect(cn('text-label', 'text-muted-foreground')).toBe('text-label text-muted-foreground');
  });

  it('lets a later type role replace an earlier size', () => {
    expect(cn('text-xs', 'text-label')).toBe('text-label');
    expect(cn('text-label', 'text-title')).toBe('text-title');
  });
});
