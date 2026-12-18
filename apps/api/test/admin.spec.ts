import request from 'supertest';
import { cueHash, type ClaimWithVerification, type LiveMessage } from '@checagem/shared';
import { AI_CLIENT } from '../src/ai/ai-client.js';
import { StubAiClient } from './stub-ai-client.js';
import { collect, connect, startApp, waitFor, type TestApp } from './helpers.js';

const SVC = 'urn:tv3:service:checagem-ao-vivo-poc';

describe('admin API (/v1/admin)', () => {
  let t: TestApp;
  let ai: StubAiClient;
  let cues: { hash: string; text: string; begin: number }[];

  /** Lists one window and verifies its claim; returns the claim + verification. */
  async function seed(text = 'O PIB cresceu 3%'): Promise<ClaimWithVerification> {
    cues = [{ hash: await cueHash(SVC, text), text, begin: 0 }];
    await request(t.http).post('/v1/cues').send({ serviceContextId: SVC, cues }).expect(202);
    const listed = await waitFor(async () => {
      const r = await request(t.http).get('/v1/claims').query({ cues: cues[0].hash });
      return r.status === 200 && !r.body.pending && r.body.claims.length ? r.body.claims[0] : null;
    });
    await request(t.http).post(`/v1/claims/${listed.claim.id}/verify`).expect(202);
    return waitFor(async () => {
      const r = await request(t.http).get(`/v1/claims/${listed.claim.id}`);
      return r.body.verification.status !== 'verificando' ? (r.body as ClaimWithVerification) : null;
    });
  }

  const patch = (id: string, body: object) => request(t.http).patch(`/v1/admin/verifications/${id}`).send(body);

  beforeEach(async () => {
    delete process.env.DATA_FILE;
    ai = new StubAiClient();
    t = await startApp((b) => b.overrideProvider(AI_CLIENT).useValue(ai));
  });

  afterEach(() => t.close());

  it('lists verifications with their claims, filtered by status', async () => {
    const seeded = await seed();
    const all = await request(t.http).get('/v1/admin/verifications').expect(200);
    expect(all.body).toEqual([seeded]);
    const confirmed = await request(t.http).get('/v1/admin/verifications').query({ status: 'confirmado' }).expect(200);
    expect(confirmed.body).toEqual([]);
    await request(t.http).get('/v1/admin/verifications').query({ status: 'xyz' }).expect(400);
  });

  /** Lists one window without verifying it. */
  async function listOnly(text: string): Promise<ClaimWithVerification> {
    const listed = [{ hash: await cueHash(SVC, text), text, begin: 0 }];
    await request(t.http).post('/v1/cues').send({ serviceContextId: SVC, cues: listed }).expect(202);
    return waitFor(async () => {
      const r = await request(t.http).get('/v1/claims').query({ cues: listed[0].hash });
      return r.status === 200 && !r.body.pending && r.body.claims.length ? r.body.claims[0] : null;
    });
  }

  it('hides claims nobody asked to verify from the default queue, and lists them on request', async () => {
    const verified = await seed('verificada');
    const pending = await listOnly('só listada');
    const queue = await request(t.http).get('/v1/admin/verifications').expect(200);
    expect(queue.body.map((i: ClaimWithVerification) => i.claim.id)).toEqual([verified.claim.id]);
    const extracted = await request(t.http).get('/v1/admin/verifications').query({ status: 'nao_verificada' }).expect(200);
    expect(extracted.body.map((i: ClaimWithVerification) => i.claim.id)).toEqual([pending.claim.id]);
  });

  it('a verdict given to an unverified claim makes it provisional; delete still works', async () => {
    const pending = await listOnly('veredito humano');
    const res = await patch(pending.verification.id, { verdict: 'falso', explanation: 'Checado à mão.' }).expect(200);
    expect(res.body.verification).toMatchObject({ status: 'provisorio', verdict: 'falso', by: 'humano' });
    const other = await listOnly('apagar');
    await request(t.http).delete(`/v1/admin/verifications/${other.verification.id}`).expect(204);
  });

  it('edits the content, marks it as human and pushes the change', async () => {
    const { verification } = await seed();
    const live = await connect(`${t.ws}/v1/live`);
    const messages = collect<LiveMessage>(live);
    const res = await patch(verification.id, {
      verdict: 'falso',
      explanation: 'Revisado: o IBGE informa 2,9%.',
      sources: [{ title: 'IBGE', url: 'https://www.ibge.gov.br/pib' }],
    }).expect(200);
    expect(res.body.verification).toMatchObject({
      verdict: 'falso',
      explanation: 'Revisado: o IBGE informa 2,9%.',
      by: 'humano',
      status: 'provisorio',
    });
    await waitFor(() => messages.find((m) => m.type === 'verification.updated'));
    live.close();
  });

  it('confirms and rejects; a rejected check disappears from the companion lookup', async () => {
    const { verification } = await seed();
    await patch(verification.id, { status: 'confirmado' }).expect(200);
    let lookup = await request(t.http).get('/v1/claims').query({ cues: cues[0].hash }).expect(200);
    expect(lookup.body.claims[0].verification.status).toBe('confirmado');

    await patch(verification.id, { status: 'rejeitado' }).expect(200);
    lookup = await request(t.http).get('/v1/claims').query({ cues: cues[0].hash }).expect(200);
    expect(lookup.body.claims).toEqual([]);

    await patch(verification.id, { status: 'provisorio' }).expect(200);
    lookup = await request(t.http).get('/v1/claims').query({ cues: cues[0].hash }).expect(200);
    expect(lookup.body.claims).toHaveLength(1);
  });

  it('refuses to confirm a check that has no verdict', async () => {
    ai.verifyError = new Error('falhou');
    const { verification } = await seed('sem veredito');
    expect(verification.status).toBe('erro');
    const res = await patch(verification.id, { status: 'confirmado' }).expect(400);
    expect(res.body.message).toMatch(/veredito/);
    await patch(verification.id, { verdict: 'verdadeiro', explanation: 'Checado à mão.', status: 'confirmado' }).expect(200);
  });

  it('validates the edit', async () => {
    const { verification } = await seed();
    await patch(verification.id, {}).expect(400);
    await patch(verification.id, { verdict: 'talvez' }).expect(400);
    await patch(verification.id, { status: 'verificando' }).expect(400);
    await patch(verification.id, { sources: [{ title: 'x', url: 'javascript:alert(1)' }] }).expect(400);
    await patch('nope', { status: 'confirmado' }).expect(404);
  });

  it('deletes a check, pushes the deletion, and 404s afterwards', async () => {
    const { claim, verification } = await seed();
    const live = await connect(`${t.ws}/v1/live`);
    const messages = collect<LiveMessage>(live);
    await request(t.http).delete(`/v1/admin/verifications/${verification.id}`).expect(204);
    await waitFor(() => messages.find((m) => m.type === 'verification.deleted'));
    expect(messages).toContainEqual({ type: 'verification.deleted', id: verification.id, claimId: claim.id });
    await request(t.http).get(`/v1/claims/${claim.id}`).expect(404);
    await request(t.http).delete(`/v1/admin/verifications/${verification.id}`).expect(404);
    live.close();
  });
});
