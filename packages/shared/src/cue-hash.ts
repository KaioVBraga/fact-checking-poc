import { sha256Hex } from './sha256.js';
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
 * Uses Web Crypto when available (Node, browsers in secure contexts), else a
 * plain-JS SHA-256, so every client computes the same key.
 */
export async function cueHash(serviceContextId: string, text: string): Promise<string> {
  const input = new TextEncoder().encode(`${serviceContextId}\n${normalizeCueText(text)}`);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return sha256Hex(input);
  const digest = await subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
