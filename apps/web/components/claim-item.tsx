import type { ClaimWithVerification } from '@checagem/shared';
import { statusLabel, verdictLabel } from '@/lib/cards';

/**
 * One listed claim. Unverified (or failed) claims are buttons: a tap asks for the check.
 * Once there is a verdict, the item opens into the verdict, explanation and sources.
 */
export default function ClaimItem({ item, onVerify }: { item: ClaimWithVerification; onVerify: (claimId: string) => void }) {
  const { claim, verification: v } = item;
  const clickable = v.status === 'nao_verificada' || v.status === 'erro';
  const decided = v.status === 'provisorio' || v.status === 'confirmado';
  const label = verdictLabel(v.verdict);

  const body = (
    <>
      <span className="claim-text">{claim.text}</span>
      {claim.quote && <span className="claim-quote">“{claim.quote}”</span>}
      <span className="claim-state">
        {decided && (
          <span className="verdict">
            <span aria-hidden>{label.icon}</span>
            {label.text}
          </span>
        )}
        <span className="chip">{statusLabel(v.status, v.by)}</span>
      </span>
    </>
  );

  return (
    <li className={`claim ${decided ? (v.verdict ?? 'none') : v.status}`}>
      {clickable ? (
        <button type="button" className="claim-button" onClick={() => onVerify(claim.id)}>
          {body}
        </button>
      ) : (
        <div className="claim-body" aria-live="polite">
          {body}
        </div>
      )}
      {v.status === 'erro' && v.error && <p className="small" style={{ color: 'var(--bad)', margin: '0.35rem 0 0' }}>{v.error}</p>}
      {decided && v.explanation && <p className="small">{v.explanation}</p>}
      {decided && v.sources.length > 0 && (
        <ul className="sources">
          {v.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
