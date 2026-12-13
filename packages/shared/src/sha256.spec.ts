import { sha256Hex } from './sha256.js';
import { cueHash } from './cue-hash.js';

const enc = (s: string) => new TextEncoder().encode(s);

describe('sha256Hex (fallback for insecure contexts)', () => {
  it('matches the FIPS 180-2 test vectors', () => {
    expect(sha256Hex(enc(''))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex(enc('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex(enc('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('agrees with Web Crypto on multi-block UTF-8 input', async () => {
    const text = 'ação '.repeat(100);
    const digest = await crypto.subtle.digest('SHA-256', enc(text));
    const expected = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    expect(sha256Hex(enc(text))).toBe(expected);
  });

  it('is what cueHash uses when crypto.subtle is unavailable', async () => {
    const withSubtle = await cueHash('svc-1', 'ola mundo');
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!;
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
    try {
      expect(await cueHash('svc-1', 'ola mundo')).toBe(withSubtle);
    } finally {
      Object.defineProperty(globalThis, 'crypto', original);
    }
  });
});
