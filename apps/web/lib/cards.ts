import {
  normalizeCueText,
  type ClaimWithVerification,
  type LiveMessage,
  type Verdict,
  type Verification,
  type VerificationStatus,
  type WindowStatus,
} from '@checagem/shared';

export interface WindowState {
  status: WindowStatus;
  error: string | null;
  claimCount: number;
}

/** The companion's listed claims (newest segment first) and the caption windows it asked about. */
export interface CardsState {
  cards: Record<string, ClaimWithVerification>;
  order: string[];
  windows: Record<string, WindowState>;
}

export const initialCards: CardsState = { cards: {}, order: [], windows: {} };

export type CardsAction =
  | LiveMessage
  | { type: 'window.requested'; windowKey: string }
  | { type: 'window.failed'; windowKey: string; error: string }
  | { type: 'claims.loaded'; windowKey: string; items: ClaimWithVerification[]; status?: WindowStatus; error?: string | null }
  | { type: 'claim.verifying'; claimId: string };

/** How far along a check is; a duplicate keeps the most advanced copy. */
const PROGRESS: Record<VerificationStatus, number> = {
  nao_verificada: 0,
  erro: 1,
  verificando: 2,
  provisorio: 3,
  confirmado: 4,
  rejeitado: -1,
};

/** Claim text compared for duplicates: case, spacing and final punctuation do not matter. */
function claimKey(text: string): string {
  return normalizeCueText(text).replace(/[.!?;:…]+$/u, '').trim();
}

function sortedOrder(cards: Record<string, ClaimWithVerification>): string[] {
  return Object.values(cards)
    .sort(
      (a, b) =>
        b.claim.segmentStart - a.claim.segmentStart ||
        a.claim.createdAt.localeCompare(b.claim.createdAt) ||
        a.claim.id.localeCompare(b.claim.id),
    )
    .map((c) => c.claim.id);
}

function remove(state: CardsState, claimId: string): CardsState {
  if (!state.cards[claimId]) return state;
  const cards = { ...state.cards };
  delete cards[claimId];
  return { ...state, cards, order: sortedOrder(cards) };
}

function upsert(state: CardsState, item: ClaimWithVerification): CardsState {
  const id = item.claim.id;
  if (item.verification.status === 'rejeitado') return remove(state, id);
  // The same claim can be listed again from an overlapping segment: show it once.
  const key = claimKey(item.claim.text);
  const twin = Object.values(state.cards).find((c) => c.claim.id !== id && claimKey(c.claim.text) === key);
  if (twin) {
    if (PROGRESS[twin.verification.status] >= PROGRESS[item.verification.status]) return state;
    state = remove(state, twin.claim.id);
  }
  const cards = { ...state.cards, [id]: item };
  return { ...state, cards, order: sortedOrder(cards) };
}

function track(state: CardsState, windowKey: string, window: WindowState): CardsState {
  return { ...state, windows: { ...state.windows, [windowKey]: window } };
}

export function cardsReducer(state: CardsState, action: CardsAction): CardsState {
  switch (action.type) {
    case 'window.requested':
      return track(state, action.windowKey, { status: 'processing', error: null, claimCount: 0 });
    case 'window.failed':
      return track(state, action.windowKey, { status: 'erro', error: action.error, claimCount: 0 });
    case 'claims.loaded': {
      let next = track(state, action.windowKey, {
        status: action.status ?? 'done',
        error: action.error ?? null,
        claimCount: action.items.length,
      });
      for (const item of action.items) {
        // Claims served from cache may come from overlapping windows: follow those too.
        if (!next.windows[item.claim.windowKey]) next = track(next, item.claim.windowKey, { status: 'done', error: null, claimCount: 0 });
        next = upsert(next, item);
      }
      return next;
    }
    case 'claim.verifying': {
      const card = state.cards[action.claimId];
      if (!card) return state;
      return upsert(state, { ...card, verification: { ...card.verification, status: 'verificando', error: null } });
    }
    case 'window.updated':
      if (!state.windows[action.windowKey]) return state;
      return track(state, action.windowKey, { status: action.status, error: action.error, claimCount: action.claimCount });
    case 'verification.updated':
      if (!state.windows[action.claim.windowKey] && !state.cards[action.claim.id]) return state;
      return upsert(state, { claim: action.claim, verification: action.verification });
    case 'verification.deleted':
      return remove(state, action.claimId);
  }
}

/** Lucide icon names; the UI maps them to components (components/ui/icons.tsx). */
export type IconName = 'CircleCheck' | 'CircleX' | 'CircleAlert' | 'CircleHelp' | 'CircleDashed';

const VERDICT_LABELS: Record<Verdict, { text: string; icon: IconName }> = {
  verdadeiro: { text: 'Verdadeiro', icon: 'CircleCheck' },
  falso: { text: 'Falso', icon: 'CircleX' },
  impreciso: { text: 'Impreciso', icon: 'CircleAlert' },
  sem_evidencia: { text: 'Sem evidência', icon: 'CircleHelp' },
};

/** Text plus icon, so a verdict never depends on colour alone. */
export function verdictLabel(verdict: Verdict | null): { text: string; icon: IconName } {
  return verdict ? VERDICT_LABELS[verdict] : { text: 'Sem veredito', icon: 'CircleDashed' };
}

/** Short label that fits a chip. The full sentence is statusDescription(). */
export function statusLabel(status: VerificationStatus, by: Verification['by']): string {
  switch (status) {
    case 'nao_verificada':
      return 'Não verificada';
    case 'verificando':
      return 'Verificando…';
    case 'provisorio':
      return by === 'humano' ? 'Provisório · editado' : 'Provisório · IA';
    case 'confirmado':
      return 'Confirmado';
    case 'rejeitado':
      return 'Rejeitado';
    case 'erro':
      return 'Erro';
  }
}

/** The full sentence behind a status, for tooltips and details. */
export function statusDescription(status: VerificationStatus, by: Verification['by']): string {
  switch (status) {
    case 'nao_verificada':
      return 'Afirmação listada, ainda não verificada';
    case 'verificando':
      return 'A IA está pesquisando as fontes';
    case 'provisorio':
      return by === 'humano' ? 'Provisório — editado por um checador' : 'Provisório — análise da IA, ainda não revisada';
    case 'confirmado':
      return 'Confirmado por um checador';
    case 'rejeitado':
      return 'Rejeitado por um checador';
    case 'erro':
      return 'A verificação falhou; tente de novo';
  }
}
