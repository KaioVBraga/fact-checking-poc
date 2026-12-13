import { describe, expect, it } from 'vitest';
import { apiUrl, wsUrl } from './api-url';

describe('api url', () => {
  it('defaults to the local API', () => {
    expect(apiUrl()).toBe('http://localhost:3001');
  });
  it('turns http into ws', () => {
    expect(wsUrl('/v1/live')).toBe('ws://localhost:3001/v1/live');
  });
});
