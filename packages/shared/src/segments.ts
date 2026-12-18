/**
 * Captions are listed in fixed 30 s segments of the media clock. Viewers of the same
 * broadcast build the same segments, so the provider's cache is shared between them.
 */
export const SEGMENT_SECONDS = 30;

/** The segment index of a cue that begins at `begin` seconds. */
export function segmentOf(begin: number): number {
  if (!Number.isFinite(begin) || begin < 0) return 0;
  return Math.floor(begin / SEGMENT_SECONDS);
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** "mm:ss–mm:ss" (or with hours) for a segment starting at `start` seconds. */
export function formatSegment(start: number): string {
  return `${clock(start)}–${clock(start + SEGMENT_SECONDS)}`;
}
