import type { ClaimWithVerification } from '@checagem/shared';
import { statusLabel, verdictLabel } from '@/lib/cards';

/** One fact-check: verdict (text + icon, never colour alone), status, explanation, sources. */
export default function VerdictCard({ item }: { item: ClaimWithVerification }) {
  const { claim, verification: v } = item;
  const label = verdictLabel(v.verdict);
  const showVerdict = v.status !== 'verificando' && v.status !== 'erro';
  return (
    <article className={`card ${showVerdict ? (v.verdict ?? 'none') : 'none'}`} aria-live="polite">
      <p style={{ margin: '0 0 0.35rem' }}>“{claim.text}”</p>
      <div className="bar" style={{ marginBottom: 0 }}>
        {showVerdict && (
          <span className="verdict">
            <span aria-hidden>{label.icon}</span>
            {label.text}
          </span>
        )}
        <span className="chip">{statusLabel(v.status, v.by)}</span>
      </div>
      {v.status === 'erro' && <p className="small" style={{ color: 'var(--bad)' }}>{v.error ?? 'Erro ao verificar'}</p>}
      {v.explanation && <p className="small">{v.explanation}</p>}
      {v.sources.length > 0 && (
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
    </article>
  );
}
