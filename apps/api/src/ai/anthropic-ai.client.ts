import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { VERDICTS, type Source } from '@checagem/shared';
import {
  AiOutputError,
  AiRefusalError,
  AiUnavailableError,
  type AiClient,
  type ExtractedClaim,
  type VerifyResult,
} from './ai-client.js';
import { AI_BETAS, AI_MODEL, EFFORT, MAX_RESUMES, MAX_SEARCHES } from './ai.config.js';
import { EXTRACT_SYSTEM, JUDGE_SYSTEM, RESEARCH_SYSTEM, extractPrompt, judgePrompt, researchPrompt } from './ai.prompts.js';
import { ALLOWED_DOMAINS, isAllowedSource } from './sources.config.js';

type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;

/** The slice of the SDK this client uses; tests pass a fake with the same shape. */
export type MessagesApi = Pick<Anthropic, 'beta'>;

const ClaimsSchema = z.object({ claims: z.array(z.object({ claim: z.string(), quote: z.string() })) });
const VerdictSchema = z.object({ verdict: z.enum(VERDICTS), explanation: z.string() });

const COMMON = { model: AI_MODEL, betas: [...AI_BETAS], fallbacks: 'default' as const };

/** Fails on a refusal or a truncated answer, before any content is read. */
function checkStop(message: Pick<BetaMessage, 'stop_reason' | 'stop_details'>): void {
  if (message.stop_reason === 'refusal') throw new AiRefusalError(message.stop_details?.category ?? null);
  if (message.stop_reason === 'max_tokens') throw new AiOutputError('A resposta do modelo foi cortada');
}

/** Maps SDK errors to the port's errors, most specific first. */
function mapError(error: unknown): unknown {
  if (error instanceof AiRefusalError || error instanceof AiOutputError) return error;
  if (error instanceof Anthropic.CredentialsError) return new AiUnavailableError('sem credencial da API do Claude');
  if (error instanceof Anthropic.AuthenticationError) return new AiUnavailableError('credencial da API inválida');
  if (error instanceof Anthropic.PermissionDeniedError) return new AiUnavailableError('sem permissão na API');
  if (error instanceof Anthropic.NotFoundError) return new AiUnavailableError(`modelo ${AI_MODEL} indisponível para a conta`);
  if (error instanceof Anthropic.RateLimitError) return new AiUnavailableError('limite de uso da API atingido');
  if (error instanceof Anthropic.APIConnectionError) return new AiUnavailableError('sem conexão com a API');
  if (error instanceof Anthropic.APIError) return new AiUnavailableError(`erro da API (${error.status ?? '?'})`);
  return error;
}

/**
 * The real model behind the fact-checks: Claude Sonnet 5.5 through the official SDK.
 * Extraction is one structured call; verification is a web-search research call
 * (sources taken from the API's citations, never from URLs the model typed),
 * then a structured verdict call.
 */
export class AnthropicAiClient implements AiClient {
  constructor(private readonly api: MessagesApi = new Anthropic()) {}

  async extractClaims(windowText: string): Promise<ExtractedClaim[]> {
    try {
      const message = await this.api.beta.messages.parse({
        ...COMMON,
        max_tokens: 2048,
        output_config: { effort: EFFORT.extract, format: betaZodOutputFormat(ClaimsSchema) },
        system: EXTRACT_SYSTEM,
        messages: [{ role: 'user', content: extractPrompt(windowText) }],
      });
      checkStop(message);
      if (!message.parsed_output) throw new AiOutputError('Resposta do modelo fora do formato esperado');
      return message.parsed_output.claims
        .map((c) => ({ text: c.claim.trim(), quote: c.quote.trim() }))
        .filter((c) => c.text.length > 0);
    } catch (error) {
      throw mapError(error);
    }
  }

  async verifyClaim(claim: string, context: string): Promise<VerifyResult> {
    try {
      const { text, sources } = await this.research(claim, context);
      const message = await this.api.beta.messages.parse({
        ...COMMON,
        max_tokens: 2048,
        output_config: { effort: EFFORT.judge, format: betaZodOutputFormat(VerdictSchema) },
        system: JUDGE_SYSTEM,
        messages: [{ role: 'user', content: judgePrompt(claim, text, sources.length) }],
      });
      checkStop(message);
      if (!message.parsed_output) throw new AiOutputError('Resposta do modelo fora do formato esperado');
      const { verdict, explanation } = message.parsed_output;
      // A verdict with no source behind it is not shown as checked.
      return { verdict: sources.length ? verdict : 'sem_evidencia', explanation: explanation.trim(), sources };
    } catch (error) {
      throw mapError(error);
    }
  }

  /** Runs the web-search turn, resuming `pause_turn` with the response sent back unchanged. */
  private async research(claim: string, context: string): Promise<{ text: string; sources: Source[] }> {
    const messages: BetaMessageParam[] = [
      { role: 'user', content: researchPrompt(claim, context, new Date().toISOString().slice(0, 10)) },
    ];
    const blocks: BetaMessage['content'] = [];
    let container: string | undefined;

    for (let attempt = 0; ; attempt++) {
      const message = await this.api.beta.messages.create({
        ...COMMON,
        max_tokens: 8192,
        output_config: { effort: EFFORT.research },
        system: RESEARCH_SYSTEM,
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: MAX_SEARCHES, allowed_domains: [...ALLOWED_DOMAINS] }],
        messages,
        ...(container ? { container } : {}),
      });
      checkStop(message);
      container = message.container?.id ?? container;
      blocks.push(...message.content);
      if (message.stop_reason !== 'pause_turn') break;
      if (attempt >= MAX_RESUMES) throw new AiOutputError('A pesquisa não terminou a tempo');
      messages.push({ role: 'assistant', content: message.content });
    }

    const text = blocks
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('')
      .trim();
    return { text, sources: collectSources(blocks) };
  }
}

/** Cited URLs first; if the text cites nothing, the search results themselves. Allow-list enforced. */
function collectSources(blocks: BetaMessage['content']): Source[] {
  const cited: Source[] = [];
  const found: Source[] = [];
  for (const block of blocks) {
    if (block.type === 'text') {
      for (const c of block.citations ?? []) {
        if (c.type === 'web_search_result_location') cited.push({ title: c.title ?? hostOf(c.url), url: c.url });
      }
    } else if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const r of block.content) found.push({ title: r.title || hostOf(r.url), url: r.url });
    }
  }
  const seen = new Set<string>();
  return (cited.length ? cited : found.slice(0, 5)).filter((s) => {
    if (seen.has(s.url) || !isAllowedSource(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
