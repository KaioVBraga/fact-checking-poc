import { describe, expect, it } from 'vitest';
import { formatSourcesText, parseSourcesText } from './sources-text';

describe('sources text (one "título | url" per line)', () => {
  it('parses lines, ignoring blanks', () => {
    expect(parseSourcesText('IBGE | https://ibge.gov.br/a\n\n  Lupa|https://lupa.uol.com.br/b  ')).toEqual({
      sources: [
        { title: 'IBGE', url: 'https://ibge.gov.br/a' },
        { title: 'Lupa', url: 'https://lupa.uol.com.br/b' },
      ],
      errors: [],
    });
  });

  it('accepts a bare URL and uses its host as the title', () => {
    expect(parseSourcesText('https://www.gov.br/x').sources).toEqual([{ title: 'www.gov.br', url: 'https://www.gov.br/x' }]);
  });

  it('reports lines that are not http(s) links', () => {
    const { sources, errors } = parseSourcesText('ok | https://a.br\nruim | javascript:alert(1)\nsó texto');
    expect(sources).toHaveLength(1);
    expect(errors).toEqual(['Linha 2: URL inválida', 'Linha 3: URL inválida']);
  });

  it('round-trips with formatSourcesText', () => {
    const sources = [{ title: 'IBGE', url: 'https://ibge.gov.br/a' }];
    expect(parseSourcesText(formatSourcesText(sources)).sources).toEqual(sources);
  });
});
