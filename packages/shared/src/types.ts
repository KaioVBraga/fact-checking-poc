/** One caption cue, times in seconds. */
export interface Cue {
  id: string;
  begin: number;
  end: number;
  text: string;
}

/** A cue as the companion sends it to the provider: its hash and text. */
export interface CueRef {
  hash: string;
  text: string;
  begin: number;
}

export const VERDICTS = ['verdadeiro', 'falso', 'impreciso', 'sem_evidencia'] as const;
export type Verdict = (typeof VERDICTS)[number];

/**
 * verificando → provisorio (AI done) → confirmado | rejeitado (a person decided).
 * erro: the AI failed; shown as an error, never as a verdict.
 */
export const VERIFICATION_STATUSES = ['verificando', 'provisorio', 'confirmado', 'rejeitado', 'erro'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface Source {
  title: string;
  url: string;
}

export interface Claim {
  id: string;
  serviceContextId: string;
  /** Sorted cue hashes of the caption window the claim came from. */
  windowKey: string;
  cueHashes: string[];
  text: string;
  createdAt: string;
}

export interface Verification {
  id: string;
  claimId: string;
  status: VerificationStatus;
  verdict: Verdict | null;
  explanation: string;
  sources: Source[];
  /** Who wrote the current verdict. */
  by: 'ia' | 'humano' | null;
  error: string | null;
  updatedAt: string;
}

export interface ClaimWithVerification {
  claim: Claim;
  verification: Verification;
}

/** Messages pushed on the provider's `/v1/live` WebSocket. */
export type LiveMessage =
  | { type: 'verification.updated'; claim: Claim; verification: Verification }
  | { type: 'verification.deleted'; id: string; claimId: string }
  | { type: 'window.done'; windowKey: string; claimCount: number };

/** `GET /tv3/current-service` (ABNT NBR 25608 §C.6.3.1, Table C.8). serviceContextId is a URN. */
export interface CurrentService {
  serviceContextId: string;
  serviceName: string;
  serviceId: number;
}

/** `GET /tv3/current-service/stream/<alias>` (§C.6.6.5). */
export interface StreamHandle {
  handle: string;
  url: string;
}

/** A caption cue as pushed on the mock TV 3.0 stream WebSocket. */
export interface CaptionMessage {
  type: 'cue';
  cueId: string;
  begin: number;
  end: number;
  imsc1: string;
}

/**
 * Error body of the TV 3.0 WebServices (ABNT NBR 25608 §C.3.2.1): every failure is
 * answered with HTTP 404 and this JSON; the codes are in Table C.1.
 */
export interface Tv3Error {
  error: number;
  description: string;
}
