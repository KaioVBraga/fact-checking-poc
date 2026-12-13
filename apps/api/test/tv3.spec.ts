import request from 'supertest';
import { CaptionsService } from '../src/tv3/captions.service.js';
import { FIXTURE_VTT } from './fixtures.js';
import { closed, collect, connect, nextMessage, startApp, waitFor, type TestApp } from './helpers.js';

describe('mock TV 3.0 WebServices', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await startApp();
    t.app.get(CaptionsService).load(FIXTURE_VTT);
  });

  afterEach(() => t.close());

  describe('GET /tv3/current-service (§C.6.3.1)', () => {
    it('returns the service with a URN serviceContextId', async () => {
      const res = await request(t.http).get('/tv3/current-service').expect(200);
      expect(res.body).toEqual({
        serviceContextId: expect.stringMatching(/^urn:/),
        serviceName: expect.any(String),
        serviceId: expect.any(Number),
      });
    });

    it('answers 404 with error 300 when nothing is playing (no subtitles loaded)', async () => {
      t.app.get(CaptionsService).unload();
      const res = await request(t.http).get('/tv3/current-service').expect(404);
      expect(res.body).toEqual({ error: 300, description: 'Nenhum serviço DTV em uso atualmente' });
    });
  });

  describe('GET /tv3/current-service/stream/:alias (§C.6.6.5)', () => {
    it('returns {handle, url} with a ws:// url for captions', async () => {
      const res = await request(t.http).get('/tv3/current-service/stream/captions').expect(200);
      expect(Object.keys(res.body).sort()).toEqual(['handle', 'url']);
      expect(res.body.url).toBe(`${t.ws}/tv3/stream/${res.body.handle}`);
    });

    it('gives a different handle on each request', async () => {
      const a = await request(t.http).get('/tv3/current-service/stream/captions');
      const b = await request(t.http).get('/tv3/current-service/stream/captions');
      expect(a.body.handle).not.toBe(b.body.handle);
    });

    it('answers error 200 for a valid alias this PoC does not relay', async () => {
      const res = await request(t.http).get('/tv3/current-service/stream/video').expect(404);
      expect(res.body.error).toBe(200);
    });

    it('answers error 101 for an unknown alias, naming the argument', async () => {
      const res = await request(t.http).get('/tv3/current-service/stream/legendas').expect(404);
      expect(res.body.error).toBe(101);
      expect(res.body.description).toMatch(/alias$/);
    });

    it('answers error 300 when no subtitles are loaded', async () => {
      t.app.get(CaptionsService).unload();
      const res = await request(t.http).get('/tv3/current-service/stream/captions').expect(404);
      expect(res.body.error).toBe(300);
    });
  });

  describe('DELETE /tv3/current-service/stream/:handle (§C.6.6.7)', () => {
    it('releases a handle with {} and then answers 305 for it', async () => {
      const { body } = await request(t.http).get('/tv3/current-service/stream/captions');
      const first = await request(t.http).delete(`/tv3/current-service/stream/${body.handle}`).expect(200);
      expect(first.body).toEqual({});
      const again = await request(t.http).delete(`/tv3/current-service/stream/${body.handle}`).expect(404);
      expect(again.body).toEqual({ error: 305, description: 'Recurso de DTV não encontrado' });
    });

    it('closes the stream socket of a released handle', async () => {
      const { body } = await request(t.http).get('/tv3/current-service/stream/captions');
      const socket = await connect(body.url);
      const code = closed(socket);
      await request(t.http).delete(`/tv3/current-service/stream/${body.handle}`).expect(200);
      expect(await code).toBe(1000);
    });
  });

  describe('caption delivery over WebSocket', () => {
    it('pushes the cue as IMSC1 when the TV reports a position inside it', async () => {
      const { body } = await request(t.http).get('/tv3/current-service/stream/captions');
      const companion = await connect(body.url);
      const tv = await connect(`${t.ws}/tv3/position`);
      const message = nextMessage<Record<string, unknown>>(companion);
      tv.send(JSON.stringify({ type: 'position', t: 3.5, paused: false }));
      const cue = await message;
      expect(cue).toMatchObject({ type: 'cue', cueId: 'c2', begin: 3, end: 5 });
      expect(cue.imsc1).toContain('Segunda legenda &amp; teste');
      companion.close();
      tv.close();
    });

    it('delivers to every open handle, and once per cue', async () => {
      const a = await request(t.http).get('/tv3/current-service/stream/captions');
      const b = await request(t.http).get('/tv3/current-service/stream/captions');
      const sa = await connect(a.body.url);
      const sb = await connect(b.body.url);
      const ma = collect<{ cueId: string }>(sa);
      const mb = collect<{ cueId: string }>(sb);
      const tv = await connect(`${t.ws}/tv3/position`);
      for (const pos of [1.1, 1.2, 1.3]) tv.send(JSON.stringify({ type: 'position', t: pos, paused: false }));
      await waitFor(() => ma.length >= 1 && mb.length >= 1);
      await new Promise((r) => setTimeout(r, 50));
      expect(ma.map((m) => m.cueId)).toEqual(['c1']);
      expect(mb.map((m) => m.cueId)).toEqual(['c1']);
      for (const s of [sa, sb, tv]) s.close();
    });

    it('closes a socket opened with an unknown handle with code 4004', async () => {
      const socket = await connect(`${t.ws}/tv3/stream/does-not-exist`);
      expect(await closed(socket)).toBe(4004);
    });

    it('ignores malformed position messages', async () => {
      const tv = await connect(`${t.ws}/tv3/position`);
      tv.send('not json');
      tv.send(JSON.stringify({ type: 'position', t: 'x' }));
      tv.send(JSON.stringify({ type: 'position', t: 1.5, paused: false }));
      await waitFor(() => t.app.get(CaptionsService).lastCueId === 'c1');
      tv.close();
    });
  });
});
