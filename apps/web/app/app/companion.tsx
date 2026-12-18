'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ArrowDown, CircleAlert, Link2, ListChecks, LoaderCircle, Plug, RotateCcw, ScanSearch, Unplug } from 'lucide-react';
import { extractTextFromImsc1, formatSegment, type CaptionMessage, type CurrentService } from '@checagem/shared';
import ClaimItem from '@/components/claim-item';
import IconButton from '@/components/ui/icon-button';
import { ApiError, getCurrentService, lookupClaims, openCaptionStream, releaseStream, submitCues, verifyClaim } from '@/lib/api';
import { buildSegments, windowKeyOf, type FeedCue } from '@/lib/caption-window';
import { cardsReducer, initialCards } from '@/lib/cards';
import { useLive } from '@/lib/use-live';

/** Lines kept in the lyrics view. */
const FEED_SIZE = 60;
/** Distance from the bottom (px) under which the lyrics keep following the newest line. */
const FOLLOW_THRESHOLD = 80;

type Phase = 'idle' | 'connecting' | 'connected' | 'lost';

/**
 * The companion app (a TV app or a phone app): pairs with the TV through the mock
 * TV 3.0 API and follows the live captions. "Listar afirmações" lists the claims of
 * the last minute; the user taps the one to verify.
 */
export default function Companion() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [service, setService] = useState<CurrentService | null>(null);
  const [feed, setFeed] = useState<FeedCue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [listing, setListing] = useState<string[]>([]);
  const [state, dispatch] = useReducer(cardsReducer, initialCards);
  const stream = useRef<{ handle: string; socket: WebSocket } | null>(null);
  /** Every cue received since pairing: listing needs whole 30 s segments, not just the feed. */
  const received = useRef(new Map<string, FeedCue>());
  const liveConnected = useLive(dispatch);
  const lyrics = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);

  // Spotify-style lyrics: follow the newest line unless the user scrolled up to read.
  useEffect(() => {
    const el = lyrics.current;
    if (el && following) el.scrollTop = el.scrollHeight;
  }, [feed, following]);

  const onLyricsScroll = () => {
    const el = lyrics.current;
    if (el) setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_THRESHOLD);
  };

  const disconnect = useCallback(async (keepalive = false) => {
    const current = stream.current;
    stream.current = null;
    if (!current) return;
    current.socket.close();
    await releaseStream(current.handle, keepalive).catch(() => undefined);
  }, []);

  // Release the TV 3.0 stream handle (§C.6.6.7) when the page goes away.
  useEffect(() => {
    const onHide = () => void disconnect(true);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      void disconnect(true);
    };
  }, [disconnect]);

  const connect = async () => {
    setPhase('connecting');
    setError(null);
    try {
      const svc = await getCurrentService();
      const { handle, url } = await openCaptionStream();
      const socket = new WebSocket(url);
      stream.current = { handle, socket };
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as CaptionMessage;
        if (message.type !== 'cue') return;
        const cue = { cueId: message.cueId, begin: message.begin, text: extractTextFromImsc1(message.imsc1) };
        received.current.set(cue.cueId, cue);
        setFeed((previous) => [...previous.filter((c) => c.cueId !== cue.cueId), cue].slice(-FEED_SIZE));
      };
      socket.onopen = () => setPhase('connected');
      socket.onclose = () => {
        if (stream.current?.socket === socket) {
          stream.current = null;
          setPhase('lost');
        }
      };
      setService(svc);
    } catch (e) {
      setPhase('idle');
      setError(e instanceof ApiError ? e.message : 'Não foi possível conectar à TV');
    }
  };

  /** Lists the claims of the current and previous 30 s segments (cached for every viewer). */
  const listClaims = async () => {
    if (!service) return;
    setError(null);
    const segments = await buildSegments(service.serviceContextId, [...received.current.values()]);
    setListing(segments.map((s) => windowKeyOf(s.cues)));
    await Promise.all(
      segments.map(async ({ cues }) => {
        const windowKey = windowKeyOf(cues);
        dispatch({ type: 'window.requested', windowKey });
        try {
          const hashes = cues.map((c) => c.hash);
          const cached = await lookupClaims(hashes);
          if (cached && !cached.error) {
            dispatch({ type: 'claims.loaded', windowKey, items: cached.claims, status: cached.pending ? 'processing' : 'done' });
            return;
          }
          const accepted = await submitCues(service.serviceContextId, cues);
          if (accepted.status === 'done') {
            const fresh = await lookupClaims(hashes);
            dispatch({ type: 'claims.loaded', windowKey, items: fresh?.claims ?? [] });
          }
          // Otherwise the claims arrive on /v1/live as the extraction finishes.
        } catch (e) {
          dispatch({ type: 'window.failed', windowKey, error: e instanceof ApiError ? e.message : 'Erro ao listar' });
        }
      }),
    );
  };

  const verify = async (claimId: string) => {
    setError(null);
    dispatch({ type: 'claim.verifying', claimId });
    try {
      await verifyClaim(claimId);
      // The verdict arrives on /v1/live.
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Erro ao verificar');
    }
  };

  const windows = listing.map((key) => state.windows[key]).filter(Boolean);
  const listingBusy = windows.some((w) => w.status === 'processing');
  const listingError = windows.find((w) => w.status === 'erro');
  const listingEmpty = windows.length > 0 && windows.every((w) => w.status === 'done' && w.claimCount === 0);
  const cards = state.order.map((id) => state.cards[id]);
  const groups: { segmentStart: number; items: typeof cards }[] = [];
  for (const item of cards) {
    const last = groups.at(-1);
    if (last && last.segmentStart === item.claim.segmentStart) last.items.push(item);
    else groups.push({ segmentStart: item.claim.segmentStart, items: [item] });
  }

  return (
    <>
      <header className="topbar">
        <span className="brand">
          <span className="brand__mark">
            <ScanSearch size={18} aria-hidden />
          </span>
          Checagem ao Vivo
        </span>
        <span className="spacer" />
        <span className="chip" title={liveConnected ? 'Recebendo checagens ao vivo' : 'Sem conexão com o servidor de checagem'}>
          <span className={`dot ${liveConnected ? 'dot--on' : ''}`} aria-hidden />
          {liveConnected ? 'Ao vivo' : 'Offline'}
        </span>
      </header>

      <main className="companion">
        <section className="companion__lyrics" aria-labelledby="legendas">
          <div className="section-title">
            <h2 id="legendas">Legendas</h2>
            <span className="spacer" />
            {phase === 'connected' && service ? (
              <>
                <span className="chip" title="Pareamento simulado">
                  <Link2 size={14} aria-hidden />
                  {service.serviceName}
                </span>
                <IconButton label="Desconectar da TV" onClick={() => void disconnect().then(() => setPhase('idle'))}>
                  <Unplug size={18} />
                </IconButton>
              </>
            ) : (
              <button className="btn btn--ghost" onClick={() => void connect()} disabled={phase === 'connecting'}>
                {phase === 'connecting' ? <LoaderCircle size={16} className="spin" aria-hidden /> : <Plug size={16} aria-hidden />}
                {phase === 'connecting' ? 'Conectando…' : 'Conectar à TV'}
              </button>
            )}
          </div>

          {error && (
            <p className="notice notice--error" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
              <CircleAlert size={18} aria-hidden />
              {error}
            </p>
          )}
          {phase === 'lost' && (
            <p className="notice notice--error" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
              <Unplug size={18} aria-hidden />
              TV desconectada.
              <button className="btn btn--ghost" onClick={() => void connect()}>
                Reconectar
              </button>
            </p>
          )}

          <div className="lyrics" ref={lyrics} onScroll={onLyricsScroll} aria-live="polite">
            {feed.length === 0 ? (
              <p className="lyrics__empty">
                {phase === 'connected' ? 'Aguardando legendas… dê play na TV.' : 'Conecte-se à TV para acompanhar as legendas.'}
              </p>
            ) : (
              feed.map((cue, i) => (
                <p key={cue.cueId} className={`lyrics__line ${i === feed.length - 1 ? 'lyrics__line--current' : ''}`}>
                  {cue.text}
                </p>
              ))
            )}
          </div>
          {!following && feed.length > 0 && (
            <div style={{ position: 'relative' }}>
              <button className="btn back-live" style={{ bottom: 'var(--s-3)' }} onClick={() => setFollowing(true)}>
                <ArrowDown size={16} aria-hidden />
                Voltar ao vivo
              </button>
            </div>
          )}

          <div className="actionbar">
            <button className="btn btn--primary btn--large" onClick={() => void listClaims()} disabled={!service || feed.length === 0 || listingBusy}>
              {listingBusy ? <LoaderCircle size={20} className="spin" aria-hidden /> : <ListChecks size={20} aria-hidden />}
              {listingBusy ? 'Listando afirmações…' : 'Listar afirmações'}
            </button>
            <p className="hint small text-3">Lista as afirmações checáveis do último minuto. Toque em uma para verificá-la.</p>
          </div>
        </section>

        <section aria-labelledby="afirmacoes">
          <div className="section-title">
            <h2 id="afirmacoes">Afirmações</h2>
            {cards.length > 0 && <span className="chip tabular">{cards.length}</span>}
          </div>

          <div className="stack">
            {listingError && (
              <p className="notice notice--error" role="alert">
                <CircleAlert size={18} aria-hidden />
                Erro ao listar{listingError.error ? `: ${listingError.error}` : ''}.
                <button className="btn btn--ghost" onClick={() => void listClaims()}>
                  <RotateCcw size={16} aria-hidden />
                  Tentar de novo
                </button>
              </p>
            )}
            {listingEmpty && (
              <p className="notice" role="status">
                <ListChecks size={18} aria-hidden />
                Nenhuma afirmação checável neste trecho.
              </p>
            )}
            {cards.length === 0 && listing.length === 0 && (
              <div className="empty">
                <ListChecks size={28} aria-hidden />
                <p style={{ marginTop: 'var(--s-3)' }}>Toque em “Listar afirmações” para ver o que foi dito de checável.</p>
              </div>
            )}

            <div>
              {groups.map((group) => (
                <div key={group.segmentStart} className="chapter">
                  <div className="chapter__head">
                    <span className="chip tabular">{formatSegment(group.segmentStart)}</span>
                  </div>
                  <ul className="claims">
                    {group.items.map((item) => (
                      <ClaimItem key={item.claim.id} item={item} onVerify={(id) => void verify(id)} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <p className="small text-3">Vereditos da IA ficam como provisórios até um checador humano confirmar.</p>
          </div>
        </section>
      </main>
    </>
  );
}
