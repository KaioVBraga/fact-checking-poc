import { cueAt, parseVtt, srtToVtt } from './subtitles.js';

const VTT = `WEBVTT

NOTE a comment block

1
00:00:01.000 --> 00:00:03.500
Primeira legenda

intro
00:03.500 --> 00:00:06.000 align:start
Segunda linha um
<i>segunda</i> linha dois

01:00:00.000 --> 01:00:02.250
Depois de uma hora
`;

describe('parseVtt', () => {
  it('parses cues with and without hours, ids and settings', () => {
    const cues = parseVtt(VTT);
    expect(cues).toEqual([
      { id: '1', begin: 1, end: 3.5, text: 'Primeira legenda' },
      { id: 'intro', begin: 3.5, end: 6, text: 'Segunda linha um <i>segunda</i> linha dois' },
      { id: 'cue-3', begin: 3600, end: 3602.25, text: 'Depois de uma hora' },
    ]);
  });

  it('handles CRLF line endings and a BOM', () => {
    const cues = parseVtt('﻿' + VTT.replace(/\n/g, '\r\n'));
    expect(cues).toHaveLength(3);
    expect(cues[0].text).toBe('Primeira legenda');
  });

  it('rejects a file without the WEBVTT header', () => {
    expect(() => parseVtt('1\n00:00:01.000 --> 00:00:02.000\nx\n')).toThrow(/WEBVTT/);
  });
});

describe('srtToVtt', () => {
  it('converts SRT into parseable VTT', () => {
    const srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\nOlá\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nTchau\r\n';
    expect(parseVtt(srtToVtt(srt))).toEqual([
      { id: '1', begin: 1, end: 2.5, text: 'Olá' },
      { id: '2', begin: 3, end: 4, text: 'Tchau' },
    ]);
  });
});

describe('cueAt', () => {
  const cues = parseVtt(VTT);

  it('finds the cue active at a time (begin inclusive, end exclusive)', () => {
    expect(cueAt(cues, 1)?.id).toBe('1');
    expect(cueAt(cues, 3.49)?.id).toBe('1');
    expect(cueAt(cues, 3.5)?.id).toBe('intro');
    expect(cueAt(cues, 3600.1)?.id).toBe('cue-3');
  });

  it('returns null in gaps and outside the range', () => {
    expect(cueAt(cues, 0.5)).toBeNull();
    expect(cueAt(cues, 6)).toBeNull();
    expect(cueAt(cues, 99999)).toBeNull();
    expect(cueAt([], 1)).toBeNull();
  });
});
