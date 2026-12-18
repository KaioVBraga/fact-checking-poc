import type {
  ClaimWithVerification,
  LiveMessage,
  Verdict,
  Verification,
  VerificationStatus,
  WindowStatus,
} from '@checagem/shared';

export interface WindowState {
  status: WindowStatus;
  error: string | null;
  claimCount: number;
}

/** The companion's verdict cards, newest first, and the caption windows it asked about. */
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
  | { type: 'claims.loaded'; windowKey: string; items: ClaimWithVerification[]; status?: WindowStatus; error?: string | null };

function upsert(state: CardsState, item: ClaimWithVerification): CardsState {
  const id = item.claim.id;
  if (item.verification.status === 'rejeitado') return remove(state, id);
  const order = state.order.includes(id) ? state.order : [id, ...state.order];
  return { ...state, cards: { ...state.cards, [id]: item }, order };
}

function remove(state: CardsState, claimId: string): CardsState {
  if (!state.cards[claimId]) return state;
  const cards = { ...state.cards };
  delete cards[claimId];
  return { ...state, cards, order: state.order.filter((id) => id !== claimId) };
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
      // Claims served from cache may come from overlapping windows: follow those too.
      for (const item of [...action.items].reverse()) {
        if (!next.windows[item.claim.windowKey]) next = track(next, item.claim.windowKey, { status: 'done', error: null, claimCount: 0 });
        next = upsert(next, item);
      }
      return next;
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

const VERDICT_LABELS: Record<Verdict, { text: string; icon: string }> = {
  verdadeiro: { text: 'Verdadeiro', icon: '✓' },
  falso: { text: 'Falso', icon: '✗' },
  impreciso: { text: 'Impreciso', icon: '≈' },
  sem_evidencia: { text: 'Sem evidência', icon: '?' },
};

/** Text plus icon, so a verdict never depends on colour alone. */
export function verdictLabel(verdict: Verdict | null): { text: string; icon: string } {
  return verdict ? VERDICT_LABELS[verdict] : { text: 'Sem veredito', icon: '…' };
}

export function statusLabel(status: VerificationStatus, by: Verification['by']): string {
  switch (status) {
    case 'nao_verificada':
      return 'Não verificada — toque para verificar';
    case 'verificando':
      return 'Verificando…';
    case 'provisorio':
      return by === 'humano' ? 'Provisório — editado por um checador' : 'Provisório — análise da IA, ainda não revisada';
    case 'confirmado':
      return 'Confirmado por um checador';
    case 'rejeitado':
      return 'Rejeitado por um checador';
    case 'erro':
      return 'Erro ao verificar';
  }
}
