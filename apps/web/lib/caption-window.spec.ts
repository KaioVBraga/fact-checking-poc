import { describe, expect, it } from 'vitest';
import { cueHash } from '@checagem/shared';
import { buildSegments, windowKeyOf } from './caption-window';

const SVC = 'urn:tv3:service:x';
const cue = (cueId: string, begin: number) => ({ cueId, begin, text: `fala ${cueId}` });

describe('buildSegments', () => {
  it('returns nothing without cues', async () => {
    expect(await buildSegments(SVC, [])).toEqual([]);
  });

  it('groups the current segment with hashes', async () => {
    const segments = await buildSegments(SVC, [cue('a', 3), cue('b', 10)]);
    expect(segments).toHaveLength(1);
    expect(segments[0].segmentStart).toBe(0);
    expect(segments[0].cues[0]).toEqual({ hash: await cueHash(SVC, 'fala a'), text: 'fala a', begin: 3 });
  });

  it('takes the previous and the current segment, newest first, and drops older ones', async () => {
    const segments = await buildSegments(SVC, [cue('old', 5), cue('p1', 31), cue('p2', 59), cue('c1', 61)]);
    expect(segments.map((s) => s.segmentStart)).toEqual([60, 30]);
    expect(segments[1].cues.map((c) => c.text)).toEqual(['fala p1', 'fala p2']);
  });

  it('follows the newest cue even if cues arrived out of order (after a seek back)', async () => {
    const segments = await buildSegments(SVC, [cue('late', 95), cue('early', 12)]);
    expect(segments.map((s) => s.segmentStart)).toEqual([90]);
  });
});

describe('windowKeyOf', () => {
  it('is the sorted, de-duplicated hashes', () => {
    expect(windowKeyOf([{ hash: 'b', text: '', begin: 0 }, { hash: 'a', text: '', begin: 0 }, { hash: 'b', text: '', begin: 1 }])).toBe('a,b');
  });
});
