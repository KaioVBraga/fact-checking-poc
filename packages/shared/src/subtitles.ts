import type { Cue } from './types.js';
import { collapseWhitespace } from './text.js';

const TIMING = /^((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})/;

/** Parses `hh:mm:ss.mmm` or `mm:ss.mmm` (comma also accepted) into seconds. */
export function parseTimestamp(value: string): number {
  const parts = value.replace(',', '.').split(':').map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** Parses a WebVTT file into cues. Multi-line cue text is joined with a space. */
export function parseVtt(source: string): Cue[] {
  const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!/^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(text)) {
    throw new Error('Arquivo de legendas inválido: falta o cabeçalho WEBVTT');
  }
  const cues: Cue[] = [];
  for (const block of text.split(/\n{2,}/).slice(1)) {
    const lines = block.split('\n').filter((line) => line.length > 0);
    const timingIndex = lines.findIndex((line) => TIMING.test(line));
    if (timingIndex < 0 || timingIndex > 1) continue; // NOTE, STYLE, REGION blocks
    const match = TIMING.exec(lines[timingIndex])!;
    const body = collapseWhitespace(lines.slice(timingIndex + 1).join(' '));
    if (!body) continue;
    cues.push({
      id: timingIndex === 1 ? lines[0].trim() : `cue-${cues.length + 1}`,
      begin: parseTimestamp(match[1]),
      end: parseTimestamp(match[2]),
      text: body,
    });
  }
  return cues;
}

/** Converts an SRT file to WebVTT (header added, comma decimals turned into dots). */
export function srtToVtt(source: string): string {
  const body = source
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${body.trim()}\n`;
}

/**
 * The cue active at time `t` (begin inclusive, end exclusive), or null.
 * Expects cues sorted by begin and not overlapping, as in broadcast captions.
 */
export function cueAt(cues: readonly Cue[], t: number): Cue | null {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (t < cue.begin) hi = mid - 1;
    else if (t >= cue.end) lo = mid + 1;
    else return cue;
  }
  return null;
}
