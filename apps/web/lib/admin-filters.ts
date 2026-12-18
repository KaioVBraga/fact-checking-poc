import type { ClaimWithVerification, VerificationStatus } from '@checagem/shared';

export type AdminFilterId = 'revisao' | Exclude<VerificationStatus, 'verificando'>;

/** The admin's filter chips, in order. "Para revisão" is everything except unverified claims. */
export const ADMIN_FILTERS: { id: AdminFilterId; label: string }[] = [
  { id: 'revisao', label: 'Para revisão' },
  { id: 'nao_verificada', label: 'Não verificadas' },
  { id: 'provisorio', label: 'Provisórias' },
  { id: 'confirmado', label: 'Confirmadas' },
  { id: 'rejeitado', label: 'Rejeitadas' },
  { id: 'erro', label: 'Erros' },
];

function matches(status: VerificationStatus, filter: AdminFilterId): boolean {
  return filter === 'revisao' ? status !== 'nao_verificada' : status === filter;
}

export function filterItems(items: readonly ClaimWithVerification[], filter: AdminFilterId): ClaimWithVerification[] {
  return items.filter((i) => matches(i.verification.status, filter));
}

export function countByStatus(items: readonly ClaimWithVerification[]): Record<AdminFilterId, number> {
  const counts = Object.fromEntries(ADMIN_FILTERS.map((f) => [f.id, 0])) as Record<AdminFilterId, number>;
  for (const { verification } of items) {
    for (const f of ADMIN_FILTERS) if (matches(verification.status, f.id)) counts[f.id] += 1;
  }
  return counts;
}
