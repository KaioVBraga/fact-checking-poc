import type { AiClient, ExtractedClaim, VerifyResult } from '../src/ai/ai-client.js';

/**
 * TEST-ONLY stand-in for the model. The running app never binds this (AC-3).
 */
export class StubAiClient implements AiClient {
  extractCalls: string[] = [];
  verifyCalls: string[] = [];
  verifyContexts: string[] = [];
  claims: ExtractedClaim[] = [{ text: 'O PIB cresceu 3% em 2025', quote: 'o PIB cresceu 3%' }];
  result: VerifyResult = {
    verdict: 'impreciso',
    explanation: 'Explicação do stub',
    sources: [{ title: 'Fonte', url: 'https://www.ibge.gov.br/x' }],
  };
  extractError: Error | null = null;
  verifyError: Error | null = null;
  /** When set, extraction waits for this promise (to test single-flight). */
  gate: Promise<void> | null = null;

  async extractClaims(windowText: string): Promise<ExtractedClaim[]> {
    this.extractCalls.push(windowText);
    if (this.gate) await this.gate;
    if (this.extractError) throw this.extractError;
    return this.claims;
  }

  async verifyClaim(claim: string, context = ''): Promise<VerifyResult> {
    this.verifyCalls.push(claim);
    this.verifyContexts.push(context);
    if (this.verifyError) throw this.verifyError;
    return this.result;
  }
}
