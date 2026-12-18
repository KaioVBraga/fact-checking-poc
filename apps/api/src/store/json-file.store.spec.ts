import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Claim, Verification } from '@checagem/shared';
import { JsonFileStore } from './json-file.store.js';

const claim: Claim = {
  id: 'cl1',
  serviceContextId: 'urn:x',
  windowKey: 'a,b',
  cueHashes: ['a', 'b'],
  text: 'afirmação',
  quote: 'afirmação',
  segmentStart: 0,
  createdAt: '2026-12-13T00:00:00.000Z',
};
const verification: Verification = {
  id: 'v1',
  claimId: 'cl1',
  status: 'provisorio',
  verdict: 'falso',
  explanation: 'x',
  sources: [],
  by: 'ia',
  error: null,
  updatedAt: '2026-12-13T00:00:00.000Z',
};

describe('JsonFileStore', () => {
  const file = () => join(mkdtempSync(join(tmpdir(), 'store-')), 'nested', 'store.json');

  it('round-trips windows, claims and verifications through the file', () => {
    const path = file();
    const a = new JsonFileStore(path);
    a.saveWindow({ windowKey: 'a,b', serviceContextId: 'urn:x', cueHashes: ['a', 'b'], text: 't', segmentStart: 0, status: 'done', error: null, claimIds: ['cl1'], updatedAt: 'now' });
    a.saveClaim(claim);
    a.saveVerification(verification);
    a.flush();
    expect(existsSync(path)).toBe(true);

    const b = new JsonFileStore(path);
    expect(b.getWindow('a,b')?.claimIds).toEqual(['cl1']);
    expect(b.getClaim('cl1')).toEqual(claim);
    expect(b.verificationOf('cl1')).toEqual(verification);
    expect(b.windowsCovering('b').map((w) => w.windowKey)).toEqual(['a,b']);
    expect(JSON.parse(readFileSync(path, 'utf8')).version).toBe(1);
  });

  it('deletes a verification together with its claim', () => {
    const s = new JsonFileStore(file());
    s.saveWindow({ windowKey: 'a,b', serviceContextId: 'urn:x', cueHashes: ['a', 'b'], text: 't', segmentStart: 0, status: 'done', error: null, claimIds: ['cl1'], updatedAt: 'now' });
    s.saveClaim(claim);
    s.saveVerification(verification);
    expect(s.deleteVerification('v1')).toEqual(claim);
    expect(s.getClaim('cl1')).toBeUndefined();
    expect(s.getVerification('v1')).toBeUndefined();
    expect(s.getWindow('a,b')?.claimIds).toEqual([]);
    expect(s.deleteVerification('v1')).toBeUndefined();
  });

  it('lists verifications newest first, optionally by status', () => {
    const s = new JsonFileStore(file());
    s.saveClaim(claim);
    s.saveClaim({ ...claim, id: 'cl2' });
    s.saveVerification(verification);
    s.saveVerification({ ...verification, id: 'v2', claimId: 'cl2', status: 'confirmado', updatedAt: '2026-12-14T00:00:00.000Z' });
    expect(s.listVerifications().map((v) => v.id)).toEqual(['v2', 'v1']);
    expect(s.listVerifications('provisorio').map((v) => v.id)).toEqual(['v1']);
  });

  it('starts empty when the file does not exist', () => {
    expect(new JsonFileStore(file()).listVerifications()).toEqual([]);
  });
});
