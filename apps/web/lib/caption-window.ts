import { cueHash, SEGMENT_SECONDS, segmentOf, type CueRef } from '@checagem/shared';

export interface FeedCue {
  cueId: string;
  begin: number;
  text: string;
}

export interface Segment {
  /** Start of the 30 s segment, in seconds of the media clock. */
  segmentStart: number;
  cues: CueRef[];
}

/**
 * The cues "Listar afirmações" sends: the segment of the newest cue received and the one
 * before it (about the last minute), newest first. Empty segments are left out.
 * Segments follow the media clock, so every viewer of the broadcast builds the same ones.
 */
export async function buildSegments(serviceContextId: string, cues: readonly FeedCue[]): Promise<Segment[]> {
  if (cues.length === 0) return [];
  const current = segmentOf(Math.max(...cues.map((c) => c.begin)));
  const segments: Segment[] = [];
  for (const index of [current, current - 1]) {
    if (index < 0) continue;
    const inSegment = cues.filter((c) => segmentOf(c.begin) === index).sort((a, b) => a.begin - b.begin);
    if (inSegment.length === 0) continue;
    segments.push({
      segmentStart: index * SEGMENT_SECONDS,
      cues: await Promise.all(
        inSegment.map(async (c) => ({ hash: await cueHash(serviceContextId, c.text), text: c.text, begin: c.begin })),
      ),
    });
  }
  return segments;
}

/** The provider's window key: sorted, de-duplicated hashes. */
export function windowKeyOf(cues: readonly CueRef[]): string {
  return [...new Set(cues.map((c) => c.hash))].sort().join(',');
}
