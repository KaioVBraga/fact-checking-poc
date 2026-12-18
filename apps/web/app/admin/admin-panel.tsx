'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Ban, Check, ChevronDown, ChevronRight, CircleAlert, Gavel, Pencil, Trash2, Undo2, X } from 'lucide-react';
import { VERDICTS, type ClaimWithVerification, type Source, type Verdict } from '@checagem/shared';
import IconButton from '@/components/ui/icon-button';
import { SourceChips } from '@/components/ui/source-chip';
import StatusBadge from '@/components/ui/status-badge';
import VerdictBadge from '@/components/ui/verdict-badge';
import { ADMIN_FILTERS, countByStatus, filterItems, type AdminFilterId } from '@/lib/admin-filters';
import { ApiError, deleteVerification, editVerification, listVerifications } from '@/lib/api';
import { statusDescription, verdictLabel } from '@/lib/cards';
import { formatSourcesText, parseSourcesText } from '@/lib/sources-text';
import { useLive } from '@/lib/use-live';

type Edit = { verdict: Verdict; explanation: string; sources: Source[] };

/** Everything the admin can see: the review queue plus the claims nobody asked to verify. */
async function loadAll(): Promise<ClaimWithVerification[]> {
  const [queue, extracted] = await Promise.all([listVerifications(), listVerifications('nao_verificada')]);
  const byId = new Map([...queue, ...extracted].map((i) => [i.verification.id, i]));
  return [...byId.values()].sort((a, b) => b.verification.updatedAt.localeCompare(a.verification.updatedAt));
}

/** The fact-checker's panel (YouTube Studio / Linear style): the human-in-the-loop step. */
export default function AdminPanel() {
  const [filter, setFilter] = useState<AdminFilterId>('revisao');
  const [items, setItems] = useState<ClaimWithVerification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ClaimWithVerification | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      setItems(await loadAll());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Erro ao carregar');
    }
  }, []);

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
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'A operação falhou');
      return false;
    }
  };

  const toggle = (id: string) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const counts = countByStatus(items);
  const visible = filterItems(items, filter);

  return (
    <>
      <header className="topbar">
        <span className="brand">
          <span className="brand__mark">
            <Gavel size={18} aria-hidden />
          </span>
          Painel do checador
        </span>
        <span className="chip" title="O painel não tem login nesta prova de conceito">
          Sem login · simulado
        </span>
        <span className="spacer" />
        <span className="chip">
          <span className={`dot ${connected ? 'dot--on' : ''}`} aria-hidden />
          {connected ? 'Ao vivo' : 'Offline'}
        </span>
      </header>

      <main className="studio">
        <div className="filters" role="tablist" aria-label="Filtrar verificações">
          {ADMIN_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`chip ${filter === f.id ? 'chip--selected' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="chip__count">{counts[f.id]}</span>
            </button>
          ))}
        </div>

        {error && (
          <p className="notice notice--error" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
            <CircleAlert size={18} aria-hidden />
            {error}
          </p>
        )}

        {visible.length === 0 ? (
          <div className="empty">Nenhuma verificação neste filtro.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col" style={{ width: 44 }}>
                  <span className="sr-only">Detalhes</span>
                </th>
                <th scope="col">Afirmação</th>
                <th scope="col">Veredito</th>
                <th scope="col">Situação</th>
                <th scope="col" style={{ textAlign: 'right' }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <Row
                  key={item.verification.id}
                  item={item}
                  open={open.has(item.verification.id)}
                  onToggle={() => toggle(item.verification.id)}
                  onEdit={() => setEditing(item)}
                  onStatus={(status) => void run(() => editVerification(item.verification.id, { status }))}
                  onDelete={() => {
                    if (window.confirm('Excluir esta verificação? O aplicativo deixará de exibi-la.')) {
                      void run(() => deleteVerification(item.verification.id));
                    }
                  }}
                />
              ))}
            </tbody>
          </table>
        )}
      </main>

      {editing && (
        <EditSheet
          item={editing}
          onClose={() => setEditing(null)}
          onSave={async (edit) => {
            if (await run(() => editVerification(editing.verification.id, edit))) setEditing(null);
          }}
        />
      )}
    </>
  );
}

function Row({
  item,
  open,
  onToggle,
  onEdit,
  onStatus,
  onDelete,
}: {
  item: ClaimWithVerification;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onStatus: (status: 'provisorio' | 'confirmado' | 'rejeitado') => void;
  onDelete: () => void;
}) {
  const { claim, verification: v } = item;
  const hasDetail = Boolean(v.explanation || v.sources.length || v.error);
  const detailId = `detail-${v.id}`;
  return (
    <>
      <tr className={open ? 'is-open' : undefined}>
        <td>
          {hasDetail && (
            <IconButton label={open ? 'Ocultar detalhes' : 'Mostrar detalhes'} aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
              {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </IconButton>
          )}
        </td>
        <td>
          <div className="table__claim" title={claim.text}>
            {claim.text}
          </div>
          <div className="table__time">{new Date(claim.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
        </td>
        <td>
          {v.verdict ? <VerdictBadge verdict={v.verdict} /> : <span className="small text-3">—</span>}
        </td>
        <td>
          <StatusBadge status={v.status} by={v.by} />
        </td>
        <td>
          <div className="table__actions">
            <IconButton label="Editar" onClick={onEdit}>
              <Pencil size={18} />
            </IconButton>
            {v.status !== 'confirmado' && (
              <IconButton label="Confirmar" onClick={() => onStatus('confirmado')} disabled={!v.verdict}>
                <Check size={18} />
              </IconButton>
            )}
            {(v.status === 'confirmado' || v.status === 'rejeitado') && (
              <IconButton label="Voltar a provisório" onClick={() => onStatus('provisorio')} disabled={!v.verdict}>
                <Undo2 size={18} />
              </IconButton>
            )}
            {v.status !== 'rejeitado' && (
              <IconButton label="Rejeitar" onClick={() => onStatus('rejeitado')}>
                <Ban size={18} />
              </IconButton>
            )}
            <IconButton label="Excluir" danger onClick={onDelete}>
              <Trash2 size={18} />
            </IconButton>
          </div>
        </td>
      </tr>
      {open && hasDetail && (
        <tr className="table__detail" id={detailId}>
          <td />
          <td colSpan={4}>
            <div className="table__detail-body">
              <p className="small text-3">{statusDescription(v.status, v.by)}</p>
              {v.error && <p style={{ color: 'var(--v-false)' }}>{v.error}</p>}
              {v.explanation && <p>{v.explanation}</p>}
              <SourceChips sources={v.sources} />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** Right-hand side panel with the edit form (F5). Esc or the scrim closes it. */
function EditSheet({ item, onSave, onClose }: { item: ClaimWithVerification; onSave: (edit: Edit) => Promise<void>; onClose: () => void }) {
  const v = item.verification;
  const [verdict, setVerdict] = useState<Verdict>(v.verdict ?? 'sem_evidencia');
  const [explanation, setExplanation] = useState(v.explanation);
  const [sourcesText, setSourcesText] = useState(formatSourcesText(v.sources));
  const [formError, setFormError] = useState<string | null>(null);
  const first = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = () => {
    const { sources, errors } = parseSourcesText(sourcesText);
    if (errors.length) {
      setFormError(`Fontes: ${errors.join('; ')}`);
      return;
    }
    void onSave({ verdict, explanation, sources });
  };

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden />
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet__head">
          <h2 id="sheet-title">Editar verificação</h2>
          <span className="spacer" />
          <IconButton label="Fechar" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="sheet__body">
          <div>
            <p className="small text-3" style={{ marginBottom: 'var(--s-1)' }}>
              Afirmação
            </p>
            <p style={{ fontWeight: 600 }}>{item.claim.text}</p>
            {item.claim.quote && <p className="small text-2" style={{ marginTop: 'var(--s-1)' }}>“{item.claim.quote}”</p>}
          </div>
          <label className="field">
            Veredito
            <select ref={first} value={verdict} onChange={(e) => setVerdict(e.target.value as Verdict)}>
              {VERDICTS.map((x) => (
                <option key={x} value={x}>
                  {verdictLabel(x).text}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Explicação
            <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} maxLength={1000} />
          </label>
          <label className="field">
            Fontes
            <span className="field__hint">Uma por linha: título | https://…</span>
            <textarea value={sourcesText} onChange={(e) => setSourcesText(e.target.value)} />
          </label>
          {formError && (
            <p className="notice notice--error" role="alert">
              <CircleAlert size={18} aria-hidden />
              {formError}
            </p>
          )}
        </div>
        <div className="sheet__foot">
          <button className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn--primary" onClick={save}>
            Salvar
          </button>
        </div>
      </aside>
    </>
  );
}
