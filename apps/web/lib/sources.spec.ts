import { describe, expect, it } from 'vitest';
import { sourceDomain } from './sources';

describe('sourceDomain', () => {
  it('shows the host without www', () => {
    expect(sourceDomain('https://www.saude.sp.gov.br/a/b?c=1')).toBe('saude.sp.gov.br');
    expect(sourceDomain('http://aosfatos.org/x')).toBe('aosfatos.org');
  });

  it('falls back to the raw value for an invalid URL', () => {
    expect(sourceDomain('não é url')).toBe('não é url');
  });
});
