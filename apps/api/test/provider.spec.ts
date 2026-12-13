import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { cueHash, type ClaimWithVerification, type CueRef, type LiveMessage } from '@checagem/shared';
import { AI_CLIENT } from '../src/ai/ai-client.js';
import { StubAiClient } from './stub-ai-client.js';
import { collect, connect, startApp, waitFor, type TestApp } from './helpers.js';

const SVC = 'urn:tv3:service:checagem-ao-vivo-poc';

async function window(...texts: string[]): Promise<CueRef[]> {
  return Promise.all(texts.map(async (text, i) => ({ hash: await cueHash(SVC, text), text, begin: i })));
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

  it('answers 404 for a window nobody has checked yet', async () => {
    await claimsFor(await window('a', 'b')).expect(404);
  });

  it('runs the AI on POST and then serves the provisional verdict from cache', async () => {
    const cues = await window('O PIB cresceu', '3% em 2025');
    const accepted = await post(cues).expect(202);
    expect(accepted.body.status).toBe('processing');

    const res = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && !r.body.pending ? r.body : null;
    });
    expect(res.claims).toHaveLength(1);
    const item = res.claims[0] as ClaimWithVerification;
    expect(item.claim.text).toBe('O PIB cresceu 3% em 2025');
    expect(item.verification).toMatchObject({ status: 'provisorio', verdict: 'impreciso', by: 'ia' });
    expect(ai.extractCalls).toEqual(['O PIB cresceu 3% em 2025']);
  });

  it('is a cache hit when every requested cue was covered by earlier windows', async () => {
    const all = await window('a', 'b', 'c');
    await post(all).expect(202);
    await waitFor(() => ai.verifyCalls.length === 1);
    await claimsFor(all.slice(1)).expect(200);
    await claimsFor([...all.slice(1), ...(await window('z'))]).expect(404);
  });

  it('runs one pipeline for concurrent POSTs of the same window (single-flight)', async () => {
    let open!: () => void;
    ai.gate = new Promise((r) => (open = r));
    const cues = await window('x', 'y');
    const [a, b] = await Promise.all([post(cues), post([...cues].reverse())]);
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    expect(a.body.windowKey).toBe(b.body.windowKey);
    open();
    await waitFor(() => ai.verifyCalls.length === 1);
    expect(ai.extractCalls).toHaveLength(1);
  });

  it('rejects a cue whose hash does not match its text (cache poisoning)', async () => {
    const [cue] = await window('texto verdadeiro');
    const res = await post([{ ...cue, text: 'texto trocado' }]).expect(400);
    expect(res.body.message).toMatch(/hash/i);
    expect(ai.extractCalls).toHaveLength(0);
  });

  it('validates the body', async () => {
    await post([]).expect(400);
    await post(await window('1', '2', '3', '4', '5', '6')).expect(400);
    await request(t.http).post('/v1/cues').send({ cues: await window('a') }).expect(400);
    await request(t.http).get('/v1/claims').expect(400);
  });

  it('records an AI failure as status "erro", never as a verdict', async () => {
    ai.verifyError = new Error('rede caiu');
    const cues = await window('falha');
    await post(cues).expect(202);
    const res = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && !r.body.pending ? r : null;
    });
    const v = (res.body.claims[0] as ClaimWithVerification).verification;
    expect(v.status).toBe('erro');
    expect(v.verdict).toBeNull();
    expect(v.error).toBeTruthy();
  });

  it('marks the window as failed when extraction fails, and lets a new POST retry it', async () => {
    ai.extractError = new Error('sem credencial');
    const cues = await window('retry');
    await post(cues).expect(202);
    const failed = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && r.body.error ? r : null;
    });
    expect(failed.body.claims).toEqual([]);
    ai.extractError = null;
    const again = await post(cues).expect(202);
    expect(again.body.status).toBe('processing');
    await waitFor(() => ai.verifyCalls.length === 1);
  });

  it('returns an empty list for a window without checkable claims', async () => {
    ai.claims = [];
    const cues = await window('bom dia');
    await post(cues).expect(202);
    const res = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && !r.body.pending ? r : null;
    });
    expect(res.body.claims).toEqual([]);
    expect(ai.verifyCalls).toHaveLength(0);
  });

  it('serves one claim by id, and 404 for an unknown one', async () => {
    const cues = await window('um');
    await post(cues).expect(202);
    await waitFor(() => ai.verifyCalls.length === 1);
    const list = await waitFor(async () => {
      const r = await claimsFor(cues);
      return r.status === 200 && r.body.claims.length ? r : null;
    });
    const id = list.body.claims[0].claim.id;
    const one = await request(t.http).get(`/v1/claims/${id}`).expect(200);
    expect(one.body.claim.id).toBe(id);
    await request(t.http).get('/v1/claims/nope').expect(404);
  });

  it('pushes verificando, then provisorio, then window.done on /v1/live', async () => {
    const live = await connect(`${t.ws}/v1/live`);
    const messages = collect<LiveMessage>(live);
    await post(await window('ao vivo')).expect(202);
    await waitFor(() => messages.some((m) => m.type === 'window.updated' && m.status === 'done'));
    const statuses = messages.flatMap((m) => (m.type === 'verification.updated' ? [m.verification.status] : []));
    expect(statuses).toEqual(['verificando', 'provisorio']);
    live.close();
  });
});
