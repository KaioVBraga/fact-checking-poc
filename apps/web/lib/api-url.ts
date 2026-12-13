const API_PORT = 3001;

/**
 * Base URL of the NestJS API. NEXT_PUBLIC_API_URL wins; otherwise port 3001 on the
 * host the page was opened from, so a phone on the same network reaches it too.
 */
export function apiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:${API_PORT}`;
  return `http://localhost:${API_PORT}`;
}

/** The API base URL with the ws:// or wss:// scheme, plus a path. */
export function wsUrl(path: string): string {
  return apiUrl().replace(/^http/, 'ws') + path;
}
