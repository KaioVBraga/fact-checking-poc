import { buildImsc1, extractTextFromImsc1 } from './imsc1.js';

describe('IMSC1', () => {
  const cue = { id: 'c1', begin: 1.5, end: 3, text: 'Tom & Jerry <i>disse</i> "oi"' };

  it('builds a TTML document with escaped text and clock times', () => {
    const xml = buildImsc1(cue);
    expect(xml).toContain('xmlns="http://www.w3.org/ns/ttml"');
    expect(xml).toContain('begin="00:00:01.500" end="00:00:03.000"');
    expect(xml).toContain('Tom &amp; Jerry disse &quot;oi&quot;');
    expect(xml).not.toContain('<i>');
  });

  it('round-trips the plain text', () => {
    expect(extractTextFromImsc1(buildImsc1(cue))).toBe('Tom & Jerry disse "oi"');
  });
});
