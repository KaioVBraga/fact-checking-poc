import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiUrl, wsUrl } from './api-url';

describe('api url', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('uses NEXT_PUBLIC_API_URL when set (trailing slash removed)', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://10.0.0.5:4000/');
    expect(apiUrl()).toBe('http://10.0.0.5:4000');
  });

  it('otherwise targets port 3001 on the host the page was opened from', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    vi.stubGlobal('window', { location: { protocol: 'http:', hostname: '192.168.0.10' } });
    expect(apiUrl()).toBe('http://192.168.0.10:3001');
  });

  it('falls back to localhost outside the browser', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(apiUrl()).toBe('http://localhost:3001');
  });

  it('turns http(s) into ws(s)', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://demo.example');
    expect(wsUrl('/v1/live')).toBe('wss://demo.example/v1/live');
  });
});
