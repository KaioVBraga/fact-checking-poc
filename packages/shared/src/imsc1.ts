import type { Cue } from './types.js';
import { collapseWhitespace, decodeEntities, escapeXml, stripTags } from './text.js';

function clock(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms % 1000, 3)}`;
}

/**
 * Wraps one cue in a minimal IMSC1 (TTML) document, the caption format TV 3.0's
 * `stream/captions` WebSocket delivers (ABNT NBR 25608 §C.6.6.5).
 */
export function buildImsc1(cue: Cue): string {
  const text = escapeXml(collapseWhitespace(decodeEntities(stripTags(cue.text))));
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="pt-BR">' +
    `<body><div><p begin="${clock(cue.begin)}" end="${clock(cue.end)}">${text}</p></div></body></tt>`
  );
}

/** Extracts the plain caption text from an IMSC1 document built by `buildImsc1`. */
export function extractTextFromImsc1(xml: string): string {
  const paragraphs = [...xml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
  return collapseWhitespace(decodeEntities(stripTags(paragraphs.join(' '))));
}
