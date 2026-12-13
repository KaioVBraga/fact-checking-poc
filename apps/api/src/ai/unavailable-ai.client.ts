import { AiUnavailableError, type AiClient, type VerifyResult } from './ai-client.js';

/** Placeholder until the Claude client is wired: every call fails visibly. */
export class UnavailableAiClient implements AiClient {
  extractClaims(): Promise<string[]> {
    return Promise.reject(new AiUnavailableError('IA não configurada'));
  }

  verifyClaim(): Promise<VerifyResult> {
    return Promise.reject(new AiUnavailableError('IA não configurada'));
  }
}
