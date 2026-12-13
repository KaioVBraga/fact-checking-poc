/** Base URL of the NestJS API as seen by the browser. */
export function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
}

/** The same base URL with the ws:// or wss:// scheme. */
export function wsUrl(path: string): string {
  return apiUrl().replace(/^http/, 'ws') + path;
}
