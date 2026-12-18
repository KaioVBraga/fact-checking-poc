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
 * nao_verificada (extracted, nobody asked to verify yet) → verificando → provisorio (AI done)
 * → confirmado | rejeitado (a person decided).
 * erro: the AI failed; shown as an error, never as a verdict.
 */
export const VERIFICATION_STATUSES = ['nao_verificada', 'verificando', 'provisorio', 'confirmado', 'rejeitado', 'erro'] as const;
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
  /** The speaker's words, as they appear in the subtitles ('' for older data). */
  quote: string;
  /** Start (seconds) of the 30 s segment the claim was listed from (0 for older data). */
  segmentStart: number;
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

/** A caption window's processing state. */
export type WindowStatus = 'processing' | 'done' | 'erro';

/** `GET /v1/claims?cues=…` response (200). */
export interface ClaimsResponse {
  claims: ClaimWithVerification[];
  /** True while a covering window is still being processed. */
  pending: boolean;
  /** pt-BR message when a covering window failed (retry with POST /v1/cues). */
  error: string | null;
}

/** `POST /v1/cues` response (202). */
export interface CuesAccepted {
  windowKey: string;
  status: WindowStatus;
}

/** Messages pushed on the provider's `/v1/live` WebSocket. */
export type LiveMessage =
  | { type: 'verification.updated'; claim: Claim; verification: Verification }
  | { type: 'verification.deleted'; id: string; claimId: string }
  | { type: 'window.updated'; windowKey: string; status: WindowStatus; claimCount: number; error: string | null };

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
