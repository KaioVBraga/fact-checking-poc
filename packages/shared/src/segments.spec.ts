import { formatSegment, SEGMENT_SECONDS, segmentOf } from './segments.js';

describe('segments', () => {
  it('uses 30 s segments aligned to the media clock', () => {
    expect(SEGMENT_SECONDS).toBe(30);
    expect(segmentOf(0)).toBe(0);
    expect(segmentOf(29.99)).toBe(0);
    expect(segmentOf(30)).toBe(1);
    expect(segmentOf(1799)).toBe(59);
  });

  it('treats invalid times as segment 0', () => {
    expect(segmentOf(-3)).toBe(0);
    expect(segmentOf(Number.NaN)).toBe(0);
  });

  it('formats a segment start as a time range', () => {
    expect(formatSegment(0)).toBe('00:00–00:30');
    expect(formatSegment(90)).toBe('01:30–02:00');
    expect(formatSegment(3570)).toBe('59:30–1:00:00');
    expect(formatSegment(3600)).toBe('1:00:00–1:00:30');
  });
});
