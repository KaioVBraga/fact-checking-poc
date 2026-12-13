import type { Source, Verdict } from '@checagem/shared';

export interface VerifyResult {
  verdict: Verdict;
  explanation: string;
  sources: Source[];
}

/**
 * The model behind the fact-checks. The running app binds the real Claude client;
 * only tests substitute it.
 */
export interface AiClient {
  /** Checkable factual claims in a caption window (empty when there are none). */
  extractClaims(windowText: string): Promise<string[]>;
  /** Verifies one claim against web evidence. `context` is the caption window. */
  verifyClaim(claim: string, context: string): Promise<VerifyResult>;
}

export const AI_CLIENT = Symbol('AI_CLIENT');

/** The model refused (stop_reason "refusal"). */
export class AiRefusalError extends Error {
  constructor(public readonly category: string | null) {
    super('O modelo recusou esta verificação');
    this.name = 'AiRefusalError';
  }
}

/** The answer was cut off or could not be parsed. */
export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiOutputError';
  }
}

/** The model could not be reached (credentials, network, limits). */
export class AiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiUnavailableError';
  }
}
