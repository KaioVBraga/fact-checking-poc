import { describe, expect, it } from 'vitest';
import { COMPANION_TABS, countNew } from './tabs';

describe('countNew', () => {
  it('counts every claim when none was seen', () => {
    expect(countNew(['a', 'b'], new Set())).toBe(2);
  });

  it('is 0 when all were seen', () => {
    expect(countNew(['a', 'b'], new Set(['a', 'b']))).toBe(0);
  });

  it('counts only claims added since, ignoring removed ones', () => {
    expect(countNew(['b', 'c', 'd'], new Set(['a', 'b']))).toBe(2);
  });
});

describe('COMPANION_TABS', () => {
  it('starts with Legendas', () => {
    expect(COMPANION_TABS.map((t) => t.id)).toEqual(['legendas', 'afirmacoes']);
  });
});
