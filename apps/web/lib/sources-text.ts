import type { Source } from '@checagem/shared';

function httpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Parses the admin's sources textarea: one "título | url" (or a bare URL) per line. */
export function parseSourcesText(text: string): { sources: Source[]; errors: string[] } {
  const sources: Source[] = [];
  const errors: string[] = [];
  text.split('\n').forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;
    const bar = line.lastIndexOf('|');
    const title = bar >= 0 ? line.slice(0, bar).trim() : '';
    const raw = bar >= 0 ? line.slice(bar + 1).trim() : line;
    const url = httpUrl(raw);
    if (!url) {
      errors.push(`Linha ${index + 1}: URL inválida`);
      return;
    }
    sources.push({ title: title || url.hostname, url: raw });
  });
  return { sources, errors };
}

export function formatSourcesText(sources: readonly Source[]): string {
  return sources.map((s) => `${s.title} | ${s.url}`).join('\n');
}
