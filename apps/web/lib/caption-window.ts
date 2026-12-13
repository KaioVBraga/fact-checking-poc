import { cueHash, type CueRef } from '@checagem/shared';

/** How many of the latest captions a "Verificar" tap sends (about 10 s of speech). */
export const WINDOW_SIZE = 3;

export interface FeedCue {
  cueId: string;
  begin: number;
  text: string;
}

/** The last WINDOW_SIZE cues, each with its cache key (Seminário 1's cue hash). */
export async function buildWindow(serviceContextId: string, feed: readonly FeedCue[]): Promise<CueRef[]> {
  const latest = feed.slice(-WINDOW_SIZE);
  return Promise.all(
    latest.map(async (cue) => ({ hash: await cueHash(serviceContextId, cue.text), text: cue.text, begin: cue.begin })),
  );
}

/** The provider's window key: sorted, de-duplicated hashes. */
export function windowKeyOf(cues: readonly CueRef[]): string {
  return [...new Set(cues.map((c) => c.hash))].sort().join(',');
}
