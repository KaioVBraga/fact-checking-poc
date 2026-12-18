import { describe, expect, it } from 'vitest';
import type { Claim, LiveMessage, Verification } from '@checagem/shared';
import { cardsReducer, initialCards, statusDescription, statusLabel, verdictLabel, type CardsState } from './cards';

const claim = (id: string, over: Partial<Claim> = {}): Claim => ({
  id,
  serviceContextId: 's',
  windowKey: 'w1',
  cueHashes: ['h'],
  text: `afirmação ${id}`,
  quote: `fala ${id}`,
  segmentStart: 0,
  createdAt: '2026-12-18T00:00:00.000Z',
  ...over,
});
const verification = (id: string, claimId: string, over: Partial<Verification> = {}): Verification => ({
  id,
  claimId,
  status: 'nao_verificada',
  verdict: null,
  explanation: '',
  sources: [],
  by: null,
  error: null,
  updatedAt: '2026-12-18T00:00:00.000Z',
  ...over,
});
const item = (id: string, claimOver: Partial<Claim> = {}, vOver: Partial<Verification> = {}) => ({
  claim: claim(id, claimOver),
  verification: verification(`v${id}`, id, vOver),
});

describe('cardsReducer', () => {
  const tracked: CardsState = { ...initialCards, windows: { w1: { status: 'processing', error: null, claimCount: 0 } } };

  it('keeps listed, unverified claims on screen', () => {
    const state = cardsReducer(initialCards, { type: 'claims.loaded', windowKey: 'w1', items: [item('c1'), item('c2')] });
    expect(state.order).toEqual(['c1', 'c2']);
    expect(state.cards.c1.verification.status).toBe('nao_verificada');
    expect(state.windows.w1.status).toBe('done');
  });

  it('orders by newest segment first, then by creation', () => {
    const state = cardsReducer(initialCards, {
      type: 'claims.loaded',
      windowKey: 'w1',
      items: [
        item('old', { segmentStart: 30, createdAt: '2026-12-18T00:00:01.000Z' }),
        item('new2', { segmentStart: 60, createdAt: '2026-12-18T00:00:03.000Z' }),
        item('new1', { segmentStart: 60, createdAt: '2026-12-18T00:00:02.000Z' }),
      ],
    });
    expect(state.order).toEqual(['new1', 'new2', 'old']);
  });

  it('shows a claim listed twice once, keeping the most advanced status', () => {
    let state = cardsReducer(initialCards, {
      type: 'claims.loaded',
      windowKey: 'w1',
      items: [item('a', { text: 'O Brasil tem 26 estados.' }, { status: 'provisorio', verdict: 'verdadeiro' })],
    });
    state = cardsReducer(state, {
      type: 'claims.loaded',
      windowKey: 'w2',
      items: [item('b', { windowKey: 'w2', text: '  o brasil tem 26 estados ' })],
    });
    expect(state.order).toEqual(['a']);
    expect(state.cards.a.verification.status).toBe('provisorio');
  });

  it('marks a clicked claim as verifying, then applies the live result', () => {
    let state = cardsReducer(initialCards, { type: 'claims.loaded', windowKey: 'w1', items: [item('c1')] });
    state = cardsReducer(state, { type: 'claim.verifying', claimId: 'c1' });
    expect(state.cards.c1.verification.status).toBe('verificando');
    state = cardsReducer(state, {
      type: 'verification.updated',
      claim: claim('c1'),
      verification: verification('vc1', 'c1', { status: 'provisorio', verdict: 'falso', by: 'ia' }),
    });
    expect(state.cards.c1.verification).toMatchObject({ status: 'provisorio', verdict: 'falso' });
  });

  it('adds claims of followed windows from the live channel, and ignores other windows', () => {
    let state = cardsReducer(tracked, { type: 'verification.updated', claim: claim('c1'), verification: verification('v1', 'c1') });
    expect(state.order).toEqual(['c1']);
    state = cardsReducer(state, { type: 'verification.updated', claim: claim('c9', { windowKey: 'other' }), verification: verification('v9', 'c9') });
    expect(state.order).toEqual(['c1']);
  });

  it('removes deleted and rejected claims', () => {
    let state = cardsReducer(initialCards, { type: 'claims.loaded', windowKey: 'w1', items: [item('c1'), item('c2')] });
    state = cardsReducer(state, { type: 'verification.updated', claim: claim('c1'), verification: verification('vc1', 'c1', { status: 'rejeitado' }) });
    state = cardsReducer(state, { type: 'verification.deleted', id: 'vc2', claimId: 'c2' });
    expect(state.order).toEqual([]);
    expect(state.cards.c2).toBeUndefined();
  });

  it('tracks window status updates for windows it follows', () => {
    const message: LiveMessage = { type: 'window.updated', windowKey: 'w1', status: 'done', claimCount: 0, error: null };
    expect(cardsReducer(tracked, message).windows.w1.status).toBe('done');
    expect(cardsReducer(tracked, { ...message, windowKey: 'zz' }).windows.zz).toBeUndefined();
  });
});

describe('labels', () => {
  it('never relies on colour alone: every verdict has text and a Lucide icon name', () => {
    expect(verdictLabel('verdadeiro')).toEqual({ text: 'Verdadeiro', icon: 'CircleCheck' });
    expect(verdictLabel('falso')).toEqual({ text: 'Falso', icon: 'CircleX' });
    expect(verdictLabel('impreciso')).toEqual({ text: 'Impreciso', icon: 'CircleAlert' });
    expect(verdictLabel('sem_evidencia')).toEqual({ text: 'Sem evidência', icon: 'CircleHelp' });
    expect(verdictLabel(null)).toEqual({ text: 'Sem veredito', icon: 'CircleDashed' });
  });

  it('gives short status labels that fit a chip', () => {
    expect(statusLabel('nao_verificada', null)).toBe('Não verificada');
    expect(statusLabel('verificando', null)).toBe('Verificando…');
    expect(statusLabel('provisorio', 'ia')).toBe('Provisório · IA');
    expect(statusLabel('provisorio', 'humano')).toBe('Provisório · editado');
    expect(statusLabel('confirmado', 'humano')).toBe('Confirmado');
    expect(statusLabel('rejeitado', 'humano')).toBe('Rejeitado');
    expect(statusLabel('erro', null)).toBe('Erro');
    for (const s of ['nao_verificada', 'verificando', 'provisorio', 'confirmado', 'rejeitado', 'erro'] as const) {
      expect(statusLabel(s, 'ia').length).toBeLessThanOrEqual(20);
    }
  });

  it('keeps the full sentence for tooltips and details', () => {
    expect(statusDescription('provisorio', 'ia')).toBe('Provisório — análise da IA, ainda não revisada');
    expect(statusDescription('provisorio', 'humano')).toBe('Provisório — editado por um checador');
    expect(statusDescription('confirmado', 'humano')).toBe('Confirmado por um checador');
    expect(statusDescription('nao_verificada', null)).toBe('Afirmação listada, ainda não verificada');
    expect(statusDescription('erro', null)).toBe('A verificação falhou; tente de novo');
  });
});
