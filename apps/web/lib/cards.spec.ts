import { describe, expect, it } from 'vitest';
import type { Claim, LiveMessage, Verification } from '@checagem/shared';
import { cardsReducer, initialCards, statusLabel, verdictLabel, type CardsState } from './cards';

const claim = (id: string, windowKey = 'w1'): Claim => ({
  id,
  serviceContextId: 's',
  windowKey,
  cueHashes: ['h'],
  text: `afirmação ${id}`,
  quote: `afirmação ${id}`,
  segmentStart: 0,
  createdAt: '2026-12-13T00:00:00.000Z',
});
const verification = (id: string, claimId: string, over: Partial<Verification> = {}): Verification => ({
  id,
  claimId,
  status: 'verificando',
  verdict: null,
  explanation: '',
  sources: [],
  by: null,
  error: null,
  updatedAt: '2026-12-13T00:00:00.000Z',
  ...over,
});

describe('cardsReducer', () => {
  const tracked: CardsState = { ...initialCards, windows: { w1: { status: 'processing', error: null, claimCount: 0 } } };

  it('adds and updates cards for windows the user asked about', () => {
    let state = cardsReducer(tracked, { type: 'verification.updated', claim: claim('c1'), verification: verification('v1', 'c1') });
    expect(state.order).toEqual(['c1']);
    state = cardsReducer(state, {
      type: 'verification.updated',
      claim: claim('c1'),
      verification: verification('v1', 'c1', { status: 'provisorio', verdict: 'falso' }),
    });
    expect(state.order).toEqual(['c1']);
    expect(state.cards.c1.verification.verdict).toBe('falso');
  });

  it('ignores claims from windows nobody here asked about', () => {
    const state = cardsReducer(tracked, {
      type: 'verification.updated',
      claim: claim('c9', 'other'),
      verification: verification('v9', 'c9'),
    });
    expect(state.order).toEqual([]);
  });

  it('still updates a card it already shows, whatever window', () => {
    const shown = cardsReducer(initialCards, { type: 'claims.loaded', windowKey: 'w2', items: [{ claim: claim('c2', 'w2'), verification: verification('v2', 'c2') }] });
    const state = cardsReducer(shown, {
      type: 'verification.updated',
      claim: claim('c2', 'w2'),
      verification: verification('v2', 'c2', { status: 'confirmado', verdict: 'verdadeiro', by: 'humano' }),
    });
    expect(state.cards.c2.verification.status).toBe('confirmado');
  });

  it('removes deleted and rejected cards', () => {
    let state = cardsReducer(tracked, { type: 'verification.updated', claim: claim('c1'), verification: verification('v1', 'c1') });
    state = cardsReducer(state, { type: 'verification.updated', claim: claim('c1'), verification: verification('v1', 'c1', { status: 'rejeitado' }) });
    expect(state.order).toEqual([]);
    state = cardsReducer(tracked, { type: 'verification.updated', claim: claim('c1'), verification: verification('v1', 'c1') });
    state = cardsReducer(state, { type: 'verification.deleted', id: 'v1', claimId: 'c1' });
    expect(state.order).toEqual([]);
    expect(state.cards.c1).toBeUndefined();
  });

  it('tracks window status updates for windows it follows', () => {
    const message: LiveMessage = { type: 'window.updated', windowKey: 'w1', status: 'done', claimCount: 0, error: null };
    expect(cardsReducer(tracked, message).windows.w1.status).toBe('done');
    expect(cardsReducer(tracked, { ...message, windowKey: 'zz' }).windows.zz).toBeUndefined();
  });

  it('shows the newest cards first', () => {
    const loaded = cardsReducer(initialCards, {
      type: 'claims.loaded',
      windowKey: 'w1',
      items: [{ claim: claim('c1'), verification: verification('v1', 'c1') }],
    });
    const more = cardsReducer(loaded, {
      type: 'claims.loaded',
      windowKey: 'w3',
      items: [{ claim: claim('c3', 'w3'), verification: verification('v3', 'c3') }],
    });
    expect(more.order).toEqual(['c3', 'c1']);
  });
});

describe('labels', () => {
  it('never relies on colour alone: every verdict has text and an icon', () => {
    expect(verdictLabel('verdadeiro')).toEqual({ text: 'Verdadeiro', icon: '✓' });
    expect(verdictLabel('falso')).toEqual({ text: 'Falso', icon: '✗' });
    expect(verdictLabel('impreciso')).toEqual({ text: 'Impreciso', icon: '≈' });
    expect(verdictLabel('sem_evidencia')).toEqual({ text: 'Sem evidência', icon: '?' });
    expect(verdictLabel(null)).toEqual({ text: 'Sem veredito', icon: '…' });
  });

  it('describes who stands behind the status', () => {
    expect(statusLabel('provisorio', 'ia')).toBe('Provisório — análise da IA, ainda não revisada');
    expect(statusLabel('provisorio', 'humano')).toBe('Provisório — editado por um checador');
    expect(statusLabel('confirmado', 'humano')).toBe('Confirmado por um checador');
    expect(statusLabel('verificando', null)).toBe('Verificando…');
    expect(statusLabel('erro', null)).toBe('Erro ao verificar');
  });
});
