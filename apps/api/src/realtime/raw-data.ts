import type { RawData } from 'ws';

/** Decodes a WebSocket frame (Buffer, ArrayBuffer or fragments) as UTF-8 text. */
export function rawToText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}

/** Parses a frame as JSON; undefined when it is not valid JSON. */
export function parseFrame(data: RawData): unknown {
  try {
    return JSON.parse(rawToText(data));
  } catch {
    return undefined;
  }
}
