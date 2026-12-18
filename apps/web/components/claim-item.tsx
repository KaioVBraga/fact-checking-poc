import type { ClaimWithVerification } from '@checagem/shared';
import { verdictLabel } from '@/lib/cards';
import { NamedIcon, StateIcon } from './ui/icons';
import { SourceChips } from './ui/source-chip';
import StatusBadge from './ui/status-badge';
import VerdictBadge from './ui/verdict-badge';

/**
 * One listed claim, as a chapter row: a state icon, the claim and the speaker's words.
 * Unverified or failed claims offer "Verificar"; a verdict opens in place.
 */
export default function ClaimItem({ item, onVerify }: { item: ClaimWithVerification; onVerify: (claimId: string) => void }) {
  const { claim, verification: v } = item;
  const decided = v.status === 'provisorio' || v.status === 'confirmado';
  const canVerify = v.status === 'nao_verificada' || v.status === 'erro';
  const tone = decided ? (v.verdict ?? 'none') : v.status;

  return (
    <li className="claim">
      <div className="claim__row">
        <span className={`claim__icon claim__icon--${tone}`}>
          {decided ? (
            <NamedIcon name={verdictLabel(v.verdict).icon} size={18} strokeWidth={2.25} />
          ) : (
            <StateIcon status={v.status} size={18} />
          )}
        </span>
        <div>
          <p className="claim__text">{claim.text}</p>
          {claim.quote && <p className="claim__quote">“{claim.quote}”</p>}
          {v.status === 'verificando' && <p className="claim__quote">Pesquisando fontes…</p>}
          {v.status === 'erro' && <p className="claim__error">{v.error ?? 'A verificação falhou.'}</p>}
        </div>
        {canVerify && (
          <button type="button" className="btn btn--ghost" onClick={() => onVerify(claim.id)}>
            {v.status === 'erro' ? 'Tentar de novo' : 'Verificar'}
          </button>
        )}
      </div>
      {decided && (
        <div className="claim__detail" aria-live="polite">
          <div className="row" style={{ flexWrap: 'wrap', gap: 'var(--s-3)' }}>
            <VerdictBadge verdict={v.verdict} />
            <StatusBadge status={v.status} by={v.by} />
          </div>
          {v.explanation && <p>{v.explanation}</p>}
          <SourceChips sources={v.sources} />
        </div>
      )}
    </li>
  );
}
