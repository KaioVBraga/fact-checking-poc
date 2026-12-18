import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  SEGMENT_SECONDS,
  segmentOf,
  type Claim,
  type ClaimsResponse,
  type ClaimWithVerification,
  type CueRef,
  type CuesAccepted,
  type Verification,
  type VerificationStatus,
} from '@checagem/shared';
import { AI_CLIENT, type AiClient, type ExtractedClaim } from '../ai/ai-client.js';
import { LiveService } from '../realtime/live.service.js';
import { Store, type WindowRecord } from '../store/store.js';

/** At most this many claims are listed per caption window. Extraction is cheap; verification is on demand. */
export const MAX_CLAIMS_PER_WINDOW = 8;

const now = () => new Date().toISOString();

/** pt-BR message for an AI failure; the technical detail goes to the log. */
function failureMessage(error: unknown, what = 'Falha na verificação'): string {
  return error instanceof Error && error.message ? `${what}: ${error.message}` : what;
}

/**
 * The fact-checking provider of the hybrid architecture: a cache keyed by cue hash,
 * one claim extraction per new window (single-flight), one verification per claim
 * only when someone asks for it (single-flight per claim), and verdicts provisional
 * until a person confirms them.
 */
@Injectable()
export class ProviderService implements OnModuleInit {
  private readonly logger = new Logger(ProviderService.name);
  private readonly inflight = new Map<string, Promise<void>>();
  private readonly verifying = new Map<string, Promise<void>>();

  constructor(
    private readonly store: Store,
    private readonly live: LiveService,
    @Inject(AI_CLIENT) private readonly ai: AiClient,
  ) {}

  /** Work interrupted by a restart is marked as failed, so it can be retried. */
  onModuleInit(): void {
    for (const window of this.store.listWindows()) {
      if (window.status === 'processing') {
        this.store.saveWindow({ ...window, status: 'erro', error: 'Processamento interrompido', updatedAt: now() });
      }
    }
    for (const v of this.store.listVerifications('verificando')) {
      this.store.saveVerification({ ...v, status: 'erro', error: 'Processamento interrompido', updatedAt: now() });
    }
  }

  /** Cache lookup. Null when some requested cue was never covered by a window. */
  lookup(cueHashes: string[]): ClaimsResponse | null {
    const windows = new Map<string, WindowRecord>();
    for (const hash of cueHashes) {
      const covering = this.store.windowsCovering(hash);
      if (covering.length === 0) return null;
      for (const w of covering) windows.set(w.windowKey, w);
    }
    const claimIds = new Set([...windows.values()].flatMap((w) => w.claimIds));
    const claims = [...claimIds]
      .map((id) => this.withVerification(id))
      .filter((c): c is ClaimWithVerification => !!c && c.verification.status !== 'rejeitado');
    const list = [...windows.values()];
    return {
      claims,
      pending: list.some((w) => w.status === 'processing'),
      error: list.find((w) => w.status === 'erro')?.error ?? null,
    };
  }

  getClaim(id: string): ClaimWithVerification | undefined {
    return this.withVerification(id);
  }

  /** Accepts a caption window; starts claim extraction unless it is cached or running. */
  submit(serviceContextId: string, cues: CueRef[]): CuesAccepted {
    const cueHashes = [...new Set(cues.map((c) => c.hash))].sort();
    const windowKey = cueHashes.join(',');
    const existing = this.store.getWindow(windowKey);
    if (this.inflight.has(windowKey)) return { windowKey, status: 'processing' };
    if (existing && existing.status !== 'erro') return { windowKey, status: existing.status };

    const window: WindowRecord = {
      windowKey,
      serviceContextId,
      cueHashes,
      text: [...cues].sort((a, b) => a.begin - b.begin).map((c) => c.text.trim()).join(' '),
      segmentStart: segmentOf(Math.min(...cues.map((c) => c.begin))) * SEGMENT_SECONDS,
      status: 'processing',
      error: null,
      claimIds: existing?.claimIds ?? [],
      updatedAt: now(),
    };
    this.saveWindow(window);
    const run = this.process(window).finally(() => this.inflight.delete(windowKey));
    this.inflight.set(windowKey, run);
    return { windowKey, status: 'processing' };
  }

  /**
   * Verifies one claim on demand. Starts the AI only for a claim nobody verified yet
   * (or whose last attempt failed); otherwise returns the current status: one
   * verification per claim for every viewer. Undefined when the claim is unknown or rejected.
   */
  requestVerification(claimId: string): VerificationStatus | undefined {
    const found = this.withVerification(claimId);
    if (!found || found.verification.status === 'rejeitado') return undefined;
    const { claim, verification } = found;
    if (this.verifying.has(claimId)) return 'verificando';
    if (verification.status !== 'nao_verificada' && verification.status !== 'erro') return verification.status;

    const started: Verification = { ...verification, status: 'verificando', error: null, updatedAt: now() };
    this.saveVerification(claim, started);
    const context = this.store.getWindow(claim.windowKey)?.text ?? claim.text;
    const run = this.verify({ claim, verification: started }, context).finally(() => this.verifying.delete(claimId));
    this.verifying.set(claimId, run);
    return 'verificando';
  }

  /** Resolves when every running extraction and verification has finished (shutdown and tests). */
  async idle(): Promise<void> {
    await Promise.allSettled([...this.inflight.values(), ...this.verifying.values()]);
  }

  private async process(window: WindowRecord): Promise<void> {
    let texts: ExtractedClaim[];
    try {
      texts = (await this.ai.extractClaims(window.text)).slice(0, MAX_CLAIMS_PER_WINDOW);
    } catch (error) {
      this.logger.error(`Extração falhou para ${window.windowKey}: ${String(error)}`);
      this.saveWindow({ ...window, status: 'erro', error: failureMessage(error, 'Falha ao listar afirmações'), updatedAt: now() });
      return;
    }

    const created = texts.map((extracted) => this.createClaim(window, extracted));
    this.saveWindow({
      ...window,
      claimIds: [...window.claimIds, ...created.map((c) => c.claim.id)],
      status: 'done',
      error: null,
      updatedAt: now(),
    });
  }

  private createClaim(window: WindowRecord, { text, quote }: ExtractedClaim): ClaimWithVerification {
    const claim: Claim = {
      id: randomUUID(),
      serviceContextId: window.serviceContextId,
      windowKey: window.windowKey,
      cueHashes: window.cueHashes,
      text,
      quote,
      segmentStart: window.segmentStart,
      createdAt: now(),
    };
    const verification: Verification = {
      id: randomUUID(),
      claimId: claim.id,
      status: 'nao_verificada',
      verdict: null,
      explanation: '',
      sources: [],
      by: null,
      error: null,
      updatedAt: now(),
    };
    this.store.saveClaim(claim);
    this.saveVerification(claim, verification);
    return { claim, verification };
  }

  private async verify({ claim, verification }: ClaimWithVerification, context: string): Promise<void> {
    try {
      const result = await this.ai.verifyClaim(claim.text, context);
      // A person may have deleted or edited it meanwhile; never overwrite their decision.
      const latest = this.store.getVerification(verification.id);
      if (!latest || this.editedByHumanSince(latest, verification)) return;
      this.saveVerification(claim, { ...latest, status: 'provisorio', ...result, by: 'ia', error: null, updatedAt: now() });
    } catch (error) {
      this.logger.error(`Verificação falhou para "${claim.text}": ${String(error)}`);
      const latest = this.store.getVerification(verification.id);
      if (!latest || this.editedByHumanSince(latest, verification)) return;
      this.saveVerification(claim, { ...latest, status: 'erro', verdict: null, error: failureMessage(error), updatedAt: now() });
    }
  }

  /**
   * True when someone changed the verification after this AI run started. While a claim is
   * being verified (single-flight), only a person in the admin can change it.
   */
  private editedByHumanSince(latest: Verification, started: Verification): boolean {
    return JSON.stringify(latest) !== JSON.stringify(started);
  }

  private withVerification(claimId: string): ClaimWithVerification | undefined {
    const claim = this.store.getClaim(claimId);
    const verification = claim && this.store.verificationOf(claimId);
    return claim && verification ? { claim, verification } : undefined;
  }

  private saveWindow(window: WindowRecord): void {
    this.store.saveWindow(window);
    this.live.broadcast({
      type: 'window.updated',
      windowKey: window.windowKey,
      status: window.status,
      claimCount: window.claimIds.length,
      error: window.error,
    });
  }

  private saveVerification(claim: Claim, verification: Verification): void {
    this.store.saveVerification(verification);
    this.live.broadcast({ type: 'verification.updated', claim, verification });
  }
}
