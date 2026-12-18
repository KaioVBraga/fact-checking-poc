import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { cueHash, type ClaimsResponse, type ClaimWithVerification, type CueRef, type LiveMessage } from '@checagem/shared';
import { AI_CLIENT } from '../src/ai/ai-client.js';
import { StubAiClient } from './stub-ai-client.js';
import { collect, connect, startApp, waitFor, type TestApp } from './helpers.js';

const SVC = 'urn:tv3:service:checagem-ao-vivo-poc';

/** Cues with begin times starting at `from` seconds, one per second. */
async function window(texts: string[], from = 0): Promise<CueRef[]> {
  return Promise.all(texts.map(async (text, i) => ({ hash: await cueHash(SVC, text), text, begin: from + i })));
}

describe('fact-checking provider (/v1)', () => {
  let t: TestApp;
  let ai: StubAiClient;

  beforeEach(async () => {
    process.env.DATA_FILE = join(mkdtempSync(join(tmpdir(), 'provider-')), 'store.json');
    ai = new StubAiClient();
    t = await startApp((b) => b.overrideProvider(AI_CLIENT).useValue(ai));
  });

  afterEach(async () => {
    await t.close();
    delete process.env.DATA_FILE;
  });

  const claimsFor = (cues: CueRef[]) =>
    request(t.http).get('/v1/claims').query({ cues: cues.map((c) => c.hash).join(',') });
  const post = (cues: CueRef[], serviceContextId = SVC) =>
    request(t.http).post('/v1/cues').send({ serviceContextId, cues });
  const verify = (id: string) => request(t.http).post(`/v1/claims/${id}/verify`);

  /** POSTs a window and waits until its extraction finished. */
  async function listed(cues: CueRef[]): Promise<ClaimsResponse> {
    await post(cues).expect(202);
    const res = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && !r.body.pending ? r : null;
    });
    return res.body as ClaimsResponse;
  }

  async function verdictOf(id: string): Promise<ClaimWithVerification> {
    return waitFor(async () => {
      const r = await request(t.http).get(`/v1/claims/${id}`);
      return r.status === 200 && r.body.verification.status !== 'verificando' ? (r.body as ClaimWithVerification) : null;
    });
  }

  describe('listing (POST /v1/cues = extraction only)', () => {
    it('answers 404 for a window nobody has listed yet', async () => {
      await claimsFor(await window(['a', 'b'])).expect(404);
    });

    it('extracts claims as nao_verificada, with quotes, and verifies nothing', async () => {
      const cues = await window(['O PIB cresceu', '3% em 2025'], 65);
      const res = await listed(cues);
      expect(res.claims).toHaveLength(1);
      expect(res.claims[0].claim).toMatchObject({ text: 'O PIB cresceu 3% em 2025', quote: 'o PIB cresceu 3%', segmentStart: 60 });
      expect(res.claims[0].verification).toMatchObject({ status: 'nao_verificada', verdict: null, by: null });
      expect(ai.extractCalls).toEqual(['O PIB cresceu 3% em 2025']);
      expect(ai.verifyCalls).toEqual([]);
    });

    it('keeps up to 8 claims per window', async () => {
      ai.claims = Array.from({ length: 10 }, (_, i) => ({ text: `afirmação ${i}`, quote: `q${i}` }));
      const res = await listed(await window(['muitas']));
      expect(res.claims).toHaveLength(8);
    });

    it('is a cache hit when every requested cue was covered by earlier windows', async () => {
      const all = await window(['a', 'b', 'c']);
      await listed(all);
      await claimsFor(all.slice(1)).expect(200);
      await claimsFor([...all.slice(1), ...(await window(['z']))]).expect(404);
    });

    it('runs one extraction for concurrent POSTs of the same window (single-flight)', async () => {
      let open!: () => void;
      ai.gate = new Promise((r) => (open = r));
      const cues = await window(['x', 'y']);
      const [a, b] = await Promise.all([post(cues), post([...cues].reverse())]);
      expect(a.body.windowKey).toBe(b.body.windowKey);
      open();
      await waitFor(async () => (await claimsFor(cues)).body.pending === false);
      expect(ai.extractCalls).toHaveLength(1);
    });

    it('accepts a 30 s segment of up to 40 cues and rejects 41, on POST and on the cache lookup', async () => {
      const forty = await window(Array.from({ length: 40 }, (_, i) => `c${i}`));
      const fortyOne = await window(Array.from({ length: 41 }, (_, i) => `d${i}`));
      await claimsFor(forty).expect(404);
      await claimsFor(fortyOne).expect(400);
      await post(forty).expect(202);
      await post(fortyOne).expect(400);
      await waitFor(async () => (await claimsFor(forty)).status === 200);
    });

    it('rejects a cue whose hash does not match its text (cache poisoning)', async () => {
      const [cue] = await window(['texto verdadeiro']);
      const res = await post([{ ...cue, text: 'texto trocado' }]).expect(400);
      expect(res.body.message).toMatch(/hash/i);
      expect(ai.extractCalls).toHaveLength(0);
    });

    it('validates the body and the query', async () => {
      await post([]).expect(400);
      await request(t.http).post('/v1/cues').send({ cues: await window(['a']) }).expect(400);
      await request(t.http).get('/v1/claims').expect(400);
    });

    it('marks the window as failed when extraction fails, and lets a new POST retry it', async () => {
      ai.extractError = new Error('sem credencial');
      const cues = await window(['retry']);
      await post(cues).expect(202);
      const failed = await waitFor(async () => {
        const r = await claimsFor(cues);
        return r.status === 200 && r.body.error ? r : null;
      });
      expect(failed.body.claims).toEqual([]);
      expect(failed.body.error).toBe('Falha ao listar afirmações: sem credencial');
      ai.extractError = null;
      expect((await post(cues).expect(202)).body.status).toBe('processing');
      await waitFor(async () => (await claimsFor(cues)).body.claims?.length === 1);
    });

    it('returns an empty list for a window without checkable claims', async () => {
      ai.claims = [];
      expect((await listed(await window(['bom dia']))).claims).toEqual([]);
    });
  });

  describe('verifying one claim (POST /v1/claims/:id/verify)', () => {
    it('verifies only the clicked claim and pushes verificando, then provisorio', async () => {
      ai.claims = [
        { text: 'Primeira afirmação', quote: 'primeira' },
        { text: 'Segunda afirmação', quote: 'segunda' },
      ];
      const res = await listed(await window(['duas afirmações']));
      const second = res.claims.find((c) => c.claim.text === 'Segunda afirmação')!;
      const live = await connect(`${t.ws}/v1/live`);
      const messages = collect<LiveMessage>(live);

      const accepted = await verify(second.claim.id).expect(202);
      expect(accepted.body.status).toBe('verificando');
      const done = await verdictOf(second.claim.id);

      expect(done.verification).toMatchObject({ status: 'provisorio', verdict: 'impreciso', by: 'ia' });
      expect(ai.verifyCalls).toEqual(['Segunda afirmação']);
      await waitFor(() => messages.filter((m) => m.type === 'verification.updated').length >= 2);
      const statuses = messages.flatMap((m) => (m.type === 'verification.updated' ? [m.verification.status] : []));
      expect(statuses).toEqual(['verificando', 'provisorio']);
      const first = res.claims.find((c) => c.claim.text === 'Primeira afirmação')!;
      expect((await request(t.http).get(`/v1/claims/${first.claim.id}`)).body.verification.status).toBe('nao_verificada');
      live.close();
    });

    it('passes the window text as context', async () => {
      const res = await listed(await window(['contexto', 'do trecho']));
      await verify(res.claims[0].claim.id).expect(202);
      await verdictOf(res.claims[0].claim.id);
      expect(ai.verifyContexts).toEqual(['contexto do trecho']);
    });

    it('runs one verification for concurrent clicks (single-flight per claim)', async () => {
      const { claims } = await listed(await window(['concorrente']));
      const id = claims[0].claim.id;
      await Promise.all([verify(id), verify(id), verify(id)]);
      await verdictOf(id);
      expect(ai.verifyCalls).toHaveLength(1);
    });

    it('does not verify again a claim that already has a verdict (cache hit)', async () => {
      const { claims } = await listed(await window(['já verificada']));
      const id = claims[0].claim.id;
      await verify(id).expect(202);
      await verdictOf(id);
      const again = await verify(id).expect(202);
      expect(again.body.status).toBe('provisorio');
      expect(ai.verifyCalls).toHaveLength(1);
    });

    it('records an AI failure as erro, never as a verdict, and retries on the next click', async () => {
      ai.verifyError = new Error('rede caiu');
      const { claims } = await listed(await window(['falha']));
      const id = claims[0].claim.id;
      await verify(id).expect(202);
      const failed = await verdictOf(id);
      expect(failed.verification).toMatchObject({ status: 'erro', verdict: null });
      expect(failed.verification.error).toBeTruthy();

      ai.verifyError = null;
      await verify(id).expect(202);
      expect((await verdictOf(id)).verification.status).toBe('provisorio');
      expect(ai.verifyCalls).toHaveLength(2);
    });

    it('answers 404 for an unknown or rejected claim', async () => {
      await verify('nope').expect(404);
      const { claims } = await listed(await window(['rejeitada']));
      const v = claims[0].verification;
      await request(t.http).patch(`/v1/admin/verifications/${v.id}`).send({ status: 'rejeitado' }).expect(200);
      await verify(claims[0].claim.id).expect(404);
    });

    it('still completes when a person edited the claim before anyone asked to verify it', async () => {
      const { claims } = await listed(await window(['editada antes']));
      const { claim, verification } = claims[0];
      await request(t.http).patch(`/v1/admin/verifications/${verification.id}`).send({ explanation: 'Nota do editor.' }).expect(200);
      await verify(claim.id).expect(202);
      expect((await verdictOf(claim.id)).verification).toMatchObject({ status: 'provisorio', by: 'ia' });
    });

    it('never overwrites a human decision with an AI result that finishes later', async () => {
      let open!: () => void;
      const gate = new Promise<void>((r) => (open = r));
      const original = ai.verifyClaim.bind(ai);
      ai.verifyClaim = async (claim: string, context: string) => {
        await gate;
        return original(claim, context);
      };
      const { claims } = await listed(await window(['corrida']));
      const { claim, verification } = claims[0];
      await verify(claim.id).expect(202);
      await request(t.http)
        .patch(`/v1/admin/verifications/${verification.id}`)
        .send({ verdict: 'verdadeiro', explanation: 'Humano primeiro.' })
        .expect(200);
      open();
      await waitFor(() => ai.verifyCalls.length === 1);
      await new Promise((r) => setTimeout(r, 50));
      const after = await request(t.http).get(`/v1/claims/${claim.id}`).expect(200);
      expect(after.body.verification).toMatchObject({ verdict: 'verdadeiro', by: 'humano' });
    });
  });

  it('serves one claim by id, and 404 for an unknown one', async () => {
    const { claims } = await listed(await window(['um']));
    const id = claims[0].claim.id;
    expect((await request(t.http).get(`/v1/claims/${id}`).expect(200)).body.claim.id).toBe(id);
    await request(t.http).get('/v1/claims/nope').expect(404);
  });
});
