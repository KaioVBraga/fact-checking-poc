import Anthropic from '@anthropic-ai/sdk';
import { AnthropicAiClient, type MessagesApi } from './anthropic-ai.client.js';
import { AiOutputError, AiRefusalError, AiUnavailableError } from './ai-client.js';
import { AI_MODEL } from './ai.config.js';
import { ALLOWED_DOMAINS } from './sources.config.js';

type Fn = ReturnType<typeof vi.fn>;

function fakeApi() {
  const create: Fn = vi.fn();
  const parse: Fn = vi.fn();
  const api = { beta: { messages: { create, parse } } } as unknown as MessagesApi;
  return { api, create, parse };
}

const textWithCitations = (text: string, citations: { url: string; title: string | null }[]) => ({
  type: 'text',
  text,
  citations: citations.map((c) => ({ type: 'web_search_result_location', cited_text: 'x', encrypted_index: 'e', ...c })),
});

const message = (over: Record<string, unknown>) => ({
  stop_reason: 'end_turn',
  stop_details: null,
  container: null,
  content: [],
  parsed_output: null,
  ...over,
});

const verdictReply = (verdict = 'falso', explanation = 'Os dados do IBGE mostram outro valor.') =>
  message({ parsed_output: { verdict, explanation } });

function expectCleanRequest(body: Record<string, unknown>) {
  expect(body.model).toBe(AI_MODEL);
  expect(AI_MODEL).toBe('claude-sonnet-5-5');
  expect(body.betas).toEqual(['server-side-fallback-2026-07-01']);
  expect(body.fallbacks).toBe('default');
  for (const key of ['temperature', 'top_p', 'top_k', 'tool_choice']) expect(body).not.toHaveProperty(key);
  expect((body.thinking as { type?: string } | undefined)?.type).not.toBe('disabled');
}

describe('AnthropicAiClient.extractClaims', () => {
  it('asks for structured claims at low effort and returns them', async () => {
    const { api, parse } = fakeApi();
    parse.mockResolvedValue(
      message({ parsed_output: { claims: [{ claim: 'O desemprego caiu para 6%.', quote: 'o desemprego caiu pra 6%' }] } }),
    );
    const claims = await new AnthropicAiClient(api).extractClaims('o desemprego caiu pra 6%');
    expect(claims).toEqual([{ text: 'O desemprego caiu para 6%.', quote: 'o desemprego caiu pra 6%' }]);
    const body = parse.mock.calls[0][0];
    expectCleanRequest(body);
    expect(body.output_config.effort).toBe('low');
    expect(body.output_config.format.type).toBe('json_schema');
    expect(JSON.stringify(body.messages)).toContain('o desemprego caiu pra 6%');
  });

  it('drops blank claims and trims quotes', async () => {
    const { api, parse } = fakeApi();
    parse.mockResolvedValue(
      message({
        parsed_output: {
          claims: [
            { claim: '  ', quote: 'x' },
            { claim: 'A inflação foi de 4%.', quote: '  a inflação foi de 4%  ' },
          ],
        },
      }),
    );
    expect(await new AnthropicAiClient(api).extractClaims('x')).toEqual([{ text: 'A inflação foi de 4%.', quote: 'a inflação foi de 4%' }]);
  });

  it('tells the model to keep the premises of rhetorical questions, with quotes, once each', async () => {
    const { api, parse } = fakeApi();
    parse.mockResolvedValue(message({ parsed_output: { claims: [] } }));
    await new AnthropicAiClient(api).extractClaims('x');
    const system = String(parse.mock.calls[0][0].system);
    expect(system).toMatch(/pergunta/i);
    expect(system).toMatch(/quote/);
    expect(system).toMatch(/uma única vez|uma vez só|apenas uma vez/i);
  });

  it('turns a refusal into AiRefusalError with its category', async () => {
    const { api, parse } = fakeApi();
    parse.mockResolvedValue(message({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'general_harms', explanation: null } }));
    const error = await new AnthropicAiClient(api).extractClaims('x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiRefusalError);
    expect((error as AiRefusalError).category).toBe('general_harms');
  });

  it('treats a truncated or unparsed answer as AiOutputError', async () => {
    const { api, parse } = fakeApi();
    parse.mockResolvedValueOnce(message({ stop_reason: 'max_tokens' }));
    await expect(new AnthropicAiClient(api).extractClaims('x')).rejects.toBeInstanceOf(AiOutputError);
    parse.mockResolvedValueOnce(message({ parsed_output: null }));
    await expect(new AnthropicAiClient(api).extractClaims('x')).rejects.toBeInstanceOf(AiOutputError);
  });

  it('maps SDK connection errors to AiUnavailableError', async () => {
    const { api, parse } = fakeApi();
    parse.mockRejectedValue(new Anthropic.APIConnectionError({ message: 'offline' }));
    await expect(new AnthropicAiClient(api).extractClaims('x')).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe('AnthropicAiClient.verifyClaim', () => {
  it('researches with allow-listed web search, then judges; sources come from citations', async () => {
    const { api, create, parse } = fakeApi();
    create.mockResolvedValue(
      message({
        content: [
          { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'desemprego' } },
          textWithCitations('Segundo o IBGE, a taxa foi 6,2%.', [
            { url: 'https://www.ibge.gov.br/a', title: 'IBGE A' },
            { url: 'https://www.ibge.gov.br/a', title: 'IBGE A (dup)' },
            { url: 'https://lupa.uol.com.br/b', title: null },
          ]),
        ],
      }),
    );
    parse.mockResolvedValue(verdictReply('impreciso', 'Foi 6,2%, não 6%.'));

    const result = await new AnthropicAiClient(api).verifyClaim('O desemprego caiu para 6%', 'contexto');

    expect(result).toEqual({
      verdict: 'impreciso',
      explanation: 'Foi 6,2%, não 6%.',
      sources: [
        { title: 'IBGE A', url: 'https://www.ibge.gov.br/a' },
        { title: 'lupa.uol.com.br', url: 'https://lupa.uol.com.br/b' },
      ],
    });
    const research = create.mock.calls[0][0];
    expectCleanRequest(research);
    expect(research.output_config.effort).toBe('medium');
    expect(research.tools).toEqual([
      { type: 'web_search_20260318', name: 'web_search', max_uses: 3, allowed_domains: [...ALLOWED_DOMAINS] },
    ]);
    const judge = parse.mock.calls[0][0];
    expectCleanRequest(judge);
    expect(JSON.stringify(judge.messages)).toContain('Segundo o IBGE, a taxa foi 6,2%.');
  });

  it('falls back to search result blocks when the text carries no citations', async () => {
    const { api, create, parse } = fakeApi();
    create.mockResolvedValue(
      message({
        content: [
          {
            type: 'web_search_tool_result',
            tool_use_id: 's1',
            content: [{ type: 'web_search_result', url: 'https://aosfatos.org/c', title: 'Aos Fatos C', encrypted_content: 'e', page_age: null }],
          },
          { type: 'text', text: 'Resumo sem citações.', citations: null },
        ],
      }),
    );
    parse.mockResolvedValue(verdictReply('verdadeiro'));
    const result = await new AnthropicAiClient(api).verifyClaim('a', 'b');
    expect(result.sources).toEqual([{ title: 'Aos Fatos C', url: 'https://aosfatos.org/c' }]);
  });

  it('never keeps a source outside the allow-list', async () => {
    const { api, create, parse } = fakeApi();
    create.mockResolvedValue(
      message({ content: [textWithCitations('x', [{ url: 'https://exemplo.com/fake', title: 'Fora' }, { url: 'https://evilgov.br/x', title: 'Parecido' }])] }),
    );
    parse.mockResolvedValue(verdictReply('falso'));
    const result = await new AnthropicAiClient(api).verifyClaim('a', 'b');
    expect(result.sources).toEqual([]);
  });

  it('reports sem_evidencia when the search found nothing usable (error result)', async () => {
    const { api, create, parse } = fakeApi();
    create.mockResolvedValue(
      message({
        content: [
          { type: 'web_search_tool_result', tool_use_id: 's1', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } },
          { type: 'text', text: 'Não encontrei.', citations: null },
        ],
      }),
    );
    parse.mockResolvedValue(verdictReply('verdadeiro', 'Acho que sim.'));
    const result = await new AnthropicAiClient(api).verifyClaim('a', 'b');
    expect(result.sources).toEqual([]);
    expect(result.verdict).toBe('sem_evidencia');
  });

  it('resumes a paused turn unchanged, keeping the container id', async () => {
    const { api, create, parse } = fakeApi();
    const pausedContent = [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q' } }];
    create
      .mockResolvedValueOnce(message({ stop_reason: 'pause_turn', container: { id: 'cnt_1', expires_at: 'x' }, content: pausedContent }))
      .mockResolvedValueOnce(message({ content: [textWithCitations('ok', [{ url: 'https://www.gov.br/z', title: 'Gov' }])] }));
    parse.mockResolvedValue(verdictReply('verdadeiro'));

    await new AnthropicAiClient(api).verifyClaim('a', 'b');

    expect(create).toHaveBeenCalledTimes(2);
    const second = create.mock.calls[1][0];
    expect(second.container).toBe('cnt_1');
    expect(second.messages).toHaveLength(2);
    expect(second.messages[1]).toEqual({ role: 'assistant', content: pausedContent });
  });

  it('gives up after 3 resumes', async () => {
    const { api, create } = fakeApi();
    create.mockResolvedValue(message({ stop_reason: 'pause_turn', content: [] }));
    await expect(new AnthropicAiClient(api).verifyClaim('a', 'b')).rejects.toBeInstanceOf(AiOutputError);
    expect(create).toHaveBeenCalledTimes(4);
  });

  it('turns a refusal during research into AiRefusalError', async () => {
    const { api, create } = fakeApi();
    create.mockResolvedValue(message({ stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: null } }));
    await expect(new AnthropicAiClient(api).verifyClaim('a', 'b')).rejects.toBeInstanceOf(AiRefusalError);
  });
});
