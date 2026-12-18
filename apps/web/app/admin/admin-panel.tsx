'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { VERDICTS, VERIFICATION_STATUSES, type ClaimWithVerification, type Verdict, type VerificationStatus } from '@checagem/shared';
import { ApiError, deleteVerification, editVerification, listVerifications } from '@/lib/api';
import { statusLabel, verdictLabel } from '@/lib/cards';
import { formatSourcesText, parseSourcesText } from '@/lib/sources-text';
import { useLive } from '@/lib/use-live';

const STATUS_NAMES: Record<VerificationStatus, string> = {
  nao_verificada: 'Não verificadas (extraídas)',
  verificando: 'Verificando',
  provisorio: 'Provisório',
  confirmado: 'Confirmado',
  rejeitado: 'Rejeitado',
  erro: 'Erro',
};

/** The fact-checker's panel: the human-in-the-loop step over the AI's checks. */
export default function AdminPanel() {
  const [filter, setFilter] = useState<VerificationStatus | ''>('');
  const [items, setItems] = useState<ClaimWithVerification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      setItems(await listVerifications(filter || undefined));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Erro ao carregar');
    }
  }, [filter]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  // Any change anywhere (AI or another checker) refreshes the list, debounced.
  const connected = useLive(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => void load(), 150);
  });

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'A operação falhou');
    }
  };

  return (
    <main className="page">
      <div className="bar">
        <h1>🧑‍⚖️ Painel do checador</h1>
        <span className="mock">sem login (simulado)</span>
        <span className="spacer" />
        <label className="small">
          Situação{' '}
          <select value={filter} onChange={(e) => setFilter(e.target.value as VerificationStatus | '')}>
            <option value="">Para revisão (todas exceto não verificadas)</option>
            {VERIFICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_NAMES[s]}
              </option>
            ))}
          </select>
        </label>
        <span className="small muted">
          <span className={`dot ${connected ? 'on' : ''}`} aria-hidden />
          {connected ? 'Ao vivo' : 'Desconectado'}
        </span>
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="muted">Nenhuma verificação {filter ? 'com essa situação' : 'ainda'}.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Afirmação</th>
              <th scope="col">Veredito e explicação</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) =>
              editing === item.verification.id ? (
                <EditRow
                  key={item.verification.id}
                  item={item}
                  onCancel={() => setEditing(null)}
                  onSave={(edit) =>
                    run(async () => {
                      await editVerification(item.verification.id, edit);
                      setEditing(null);
                    })
                  }
                  onError={setError}
                />
              ) : (
                <Row
                  key={item.verification.id}
                  item={item}
                  onEdit={() => setEditing(item.verification.id)}
                  onStatus={(status) => run(() => editVerification(item.verification.id, { status }))}
                  onDelete={() => {
                    if (window.confirm('Excluir esta verificação? O aplicativo deixará de exibi-la.')) {
                      void run(() => deleteVerification(item.verification.id));
                    }
                  }}
                />
              ),
            )}
          </tbody>
        </table>
      )}
    </main>
  );
}

function Row({
  item,
  onEdit,
  onStatus,
  onDelete,
}: {
  item: ClaimWithVerification;
  onEdit: () => void;
  onStatus: (status: 'provisorio' | 'confirmado' | 'rejeitado') => void;
  onDelete: () => void;
}) {
  const { claim, verification: v } = item;
  const label = verdictLabel(v.verdict);
  return (
    <tr>
      <td>
        “{claim.text}”
        <div className="small muted">{new Date(claim.createdAt).toLocaleTimeString('pt-BR')}</div>
      </td>
      <td>
        <span className="verdict">
          <span aria-hidden>{label.icon}</span>
          {label.text}
        </span>
        {v.explanation && <p className="small">{v.explanation}</p>}
        {v.error && <p className="small" style={{ color: 'var(--bad)' }}>{v.error}</p>}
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
      </td>
      <td>
        <span className="chip">{statusLabel(v.status, v.by)}</span>
      </td>
      <td>
        <div className="actions">
          <button onClick={onEdit}>Editar</button>
          {v.status !== 'confirmado' && (
            <button className="primary" onClick={() => onStatus('confirmado')} disabled={!v.verdict}>
              Confirmar
            </button>
          )}
          {v.status !== 'rejeitado' && <button onClick={() => onStatus('rejeitado')}>Rejeitar</button>}
          {(v.status === 'confirmado' || v.status === 'rejeitado') && (
            <button onClick={() => onStatus('provisorio')} disabled={!v.verdict}>
              Voltar a provisório
            </button>
          )}
          <button className="danger" onClick={onDelete}>
            Excluir
          </button>
        </div>
      </td>
    </tr>
  );
}

function EditRow({
  item,
  onSave,
  onCancel,
  onError,
}: {
  item: ClaimWithVerification;
  onSave: (edit: { verdict: Verdict; explanation: string; sources: { title: string; url: string }[] }) => Promise<void>;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const v = item.verification;
  const [verdict, setVerdict] = useState<Verdict>(v.verdict ?? 'sem_evidencia');
  const [explanation, setExplanation] = useState(v.explanation);
  const [sourcesText, setSourcesText] = useState(formatSourcesText(v.sources));

  const save = () => {
    const { sources, errors } = parseSourcesText(sourcesText);
    if (errors.length) {
      onError(`Fontes: ${errors.join('; ')}`);
      return;
    }
    void onSave({ verdict, explanation, sources });
  };

  return (
    <tr>
      <td>“{item.claim.text}”</td>
      <td colSpan={2}>
        <div className="edit">
          <label>
            Veredito{' '}
            <select value={verdict} onChange={(e) => setVerdict(e.target.value as Verdict)}>
              {VERDICTS.map((x) => (
                <option key={x} value={x}>
                  {verdictLabel(x).text}
                </option>
              ))}
            </select>
          </label>
          <label>
            Explicação
            <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} maxLength={1000} />
          </label>
          <label>
            Fontes (uma por linha: <code>título | https://…</code>)
            <textarea value={sourcesText} onChange={(e) => setSourcesText(e.target.value)} />
          </label>
        </div>
      </td>
      <td>
        <div className="actions">
          <button className="primary" onClick={save}>
            Salvar
          </button>
          <button onClick={onCancel}>Cancelar</button>
        </div>
      </td>
    </tr>
  );
}
