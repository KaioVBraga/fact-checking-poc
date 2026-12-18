import { describe, expect, it } from 'vitest';
import type { ClaimWithVerification, VerificationStatus } from '@checagem/shared';
import { ADMIN_FILTERS, countByStatus, filterItems } from './admin-filters';

const item = (id: string, status: VerificationStatus) =>
  ({ claim: { id }, verification: { id: `v${id}`, status } }) as unknown as ClaimWithVerification;

const items = [item('a', 'provisorio'), item('b', 'confirmado'), item('c', 'nao_verificada'), item('d', 'nao_verificada'), item('e', 'erro')];

describe('admin filters', () => {
  it('counts each filter; the review queue leaves unverified claims out', () => {
    expect(countByStatus(items)).toEqual({ revisao: 3, nao_verificada: 2, provisorio: 1, confirmado: 1, rejeitado: 0, erro: 1 });
  });

  it('filters the items for the selected chip', () => {
    expect(filterItems(items, 'revisao').map((i) => i.claim.id)).toEqual(['a', 'b', 'e']);
    expect(filterItems(items, 'nao_verificada').map((i) => i.claim.id)).toEqual(['c', 'd']);
  });

  it('lists the chips in order, review queue first', () => {
    expect(ADMIN_FILTERS.map((f) => f.id)).toEqual(['revisao', 'nao_verificada', 'provisorio', 'confirmado', 'rejeitado', 'erro']);
    expect(ADMIN_FILTERS[0].label).toBe('Para revisão');
  });
});
