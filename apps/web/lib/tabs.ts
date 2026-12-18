export type CompanionTab = 'legendas' | 'afirmacoes';

export const COMPANION_TABS: { id: CompanionTab; label: string }[] = [
  { id: 'legendas', label: 'Legendas' },
  { id: 'afirmacoes', label: 'Afirmações' },
];

/** Claims listed since the user last opened the "Afirmações" tab. */
export function countNew(currentIds: readonly string[], seenIds: ReadonlySet<string>): number {
  return currentIds.filter((id) => !seenIds.has(id)).length;
}
