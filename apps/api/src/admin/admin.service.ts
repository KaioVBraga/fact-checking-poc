import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ClaimWithVerification, Source, Verdict, VerificationStatus } from '@checagem/shared';
import { LiveService } from '../realtime/live.service.js';
import { Store } from '../store/store.js';

export interface VerificationEdit {
  verdict?: Verdict;
  explanation?: string;
  sources?: Source[];
  status?: Extract<VerificationStatus, 'provisorio' | 'confirmado' | 'rejeitado'>;
}

/** The human-in-the-loop step: a person edits, confirms, rejects or deletes an AI check. */
@Injectable()
export class AdminService {
  constructor(
    private readonly store: Store,
    private readonly live: LiveService,
  ) {}

  /** The review queue. Without a status, claims nobody asked to verify (nao_verificada) are left out. */
  list(status?: VerificationStatus): ClaimWithVerification[] {
    const verifications = this.store.listVerifications(status).filter((v) => status || v.status !== 'nao_verificada');
    return verifications.flatMap((verification) => {
      const claim = this.store.getClaim(verification.claimId);
      return claim ? [{ claim, verification }] : [];
    });
  }

  edit(id: string, edit: VerificationEdit): ClaimWithVerification {
    const current = this.store.getVerification(id);
    const claim = current && this.store.getClaim(current.claimId);
    if (!current || !claim) throw new NotFoundException('Verificação não encontrada');

    const verdict = edit.verdict ?? current.verdict;
    let status = edit.status ?? current.status;
    // A person giving a verdict to a check that failed, is running or was never verified makes it provisional.
    if (!edit.status && edit.verdict && (status === 'erro' || status === 'verificando' || status === 'nao_verificada')) {
      status = 'provisorio';
    }
    if ((status === 'confirmado' || status === 'provisorio') && !verdict) {
      throw new BadRequestException('Defina um veredito antes de confirmar ou publicar esta verificação');
    }

    const verification = {
      ...current,
      verdict,
      explanation: edit.explanation ?? current.explanation,
      sources: edit.sources ?? current.sources,
      status,
      error: status === 'erro' ? current.error : null,
      by: 'humano' as const,
      updatedAt: new Date().toISOString(),
    };
    this.store.saveVerification(verification);
    this.live.broadcast({ type: 'verification.updated', claim, verification });
    return { claim, verification };
  }

  remove(id: string): void {
    const verification = this.store.getVerification(id);
    if (!verification) throw new NotFoundException('Verificação não encontrada');
    this.store.deleteVerification(id);
    this.live.broadcast({ type: 'verification.deleted', id, claimId: verification.claimId });
  }
}
