import { cueHash, normalizeCueText } from './cue-hash.js';

describe('normalizeCueText', () => {
  it('strips tags, decodes entities, collapses whitespace and lower-cases', () => {
    expect(normalizeCueText('  <i>O PIB</i>  cresceu\n 3% &amp; mais ')).toBe('o pib cresceu 3% & mais');
  });

  it('decodes the basic XML entities', () => {
    expect(normalizeCueText('&lt;a&gt; &quot;b&quot; &#39;c&#39; d&nbsp;e')).toBe('<a> "b" \'c\' d e');
  });
});

describe('cueHash', () => {
  it('is a 64-char lowercase hex SHA-256', async () => {
    expect(await cueHash('svc-1', 'texto')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('matches SHA-256 of "<serviceContextId>\\n<normalized text>"', async () => {
    // Reference value: printf 'svc-1\\nola mundo' | sha256sum
    expect(await cueHash('svc-1', '  <b>Ola</b>   MUNDO ')).toBe(
      '10bff00fb32fe764495901e0e07bedb2d185f7cadd81f07df4c8935985df2185',
    );
  });

  it('ignores spacing and case differences', async () => {
    expect(await cueHash('svc-1', 'O  PIB cresceu')).toBe(await cueHash('svc-1', 'o pib cresceu'));
  });

  it('depends on the service context', async () => {
    expect(await cueHash('svc-1', 'o pib cresceu')).not.toBe(await cueHash('svc-2', 'o pib cresceu'));
  });
});
