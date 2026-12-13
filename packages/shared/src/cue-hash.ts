import { collapseWhitespace, decodeEntities, stripTags } from './text.js';

/**
 * Canonical form of a caption's text, so the same sentence hashes the same way
 * whatever its markup, spacing or case.
 */
export function normalizeCueText(text: string): string {
  return collapseWhitespace(decodeEntities(stripTags(text))).toLowerCase();
}

/**
 * The cache key of a caption cue (Seminário 1, hybrid architecture):
 * SHA-256(serviceContextId + "\n" + normalizeCueText(text)), as lowercase hex.
 * Uses Web Crypto so the same code runs in Node and in the browser.
 */
export async function cueHash(serviceContextId: string, text: string): Promise<string> {
  const input = new TextEncoder().encode(`${serviceContextId}\n${normalizeCueText(text)}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
