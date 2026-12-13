'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { extractTextFromImsc1, type CaptionMessage, type CurrentService } from '@checagem/shared';
import VerdictCard from '@/components/verdict-card';
import { ApiError, getCurrentService, lookupClaims, openCaptionStream, releaseStream, submitCues } from '@/lib/api';
import { buildWindow, windowKeyOf, type FeedCue } from '@/lib/caption-window';
import { cardsReducer, initialCards } from '@/lib/cards';
import { useLive } from '@/lib/use-live';

const FEED_SIZE = 8;

type Phase = 'idle' | 'connecting' | 'connected' | 'lost';

/**
 * The companion app (a TV app or a phone app): pairs with the TV through the mock
 * TV 3.0 API, follows the live captions, and asks the provider to check them.
 */
export default function Companion() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [service, setService] = useState<CurrentService | null>(null);
  const [feed, setFeed] = useState<FeedCue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<string | null>(null);
  const [state, dispatch] = useReducer(cardsReducer, initialCards);
  const stream = useRef<{ handle: string; socket: WebSocket } | null>(null);
  const liveConnected = useLive(dispatch);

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

  const verify = async () => {
    if (!service || feed.length === 0) return;
    setError(null);
    const cues = await buildWindow(service.serviceContextId, feed);
    const windowKey = windowKeyOf(cues);
    setLatest(windowKey);
    dispatch({ type: 'window.requested', windowKey });
    try {
      const cached = await lookupClaims(cues.map((c) => c.hash));
      if (cached && !cached.error) {
        dispatch({ type: 'claims.loaded', windowKey, items: cached.claims, status: cached.pending ? 'processing' : 'done' });
        return;
      }
      const accepted = await submitCues(service.serviceContextId, cues);
      if (accepted.status === 'done') {
        const fresh = await lookupClaims(cues.map((c) => c.hash));
        dispatch({ type: 'claims.loaded', windowKey, items: fresh?.claims ?? [] });
      }
    } catch (e) {
      dispatch({ type: 'window.failed', windowKey, error: e instanceof ApiError ? e.message : 'Erro ao verificar' });
    }
  };

  const current = latest ? state.windows[latest] : undefined;
  const cards = state.order.map((id) => state.cards[id]);

  return (
    <main className="page">
      <div className="bar">
        <h1>📱 Checagem ao Vivo</h1>
        <span className="spacer" />
        <span className="small muted">
          <span className={`dot ${liveConnected ? 'on' : ''}`} aria-hidden />
          {liveConnected ? 'Checagens ao vivo' : 'Sem conexão com o servidor de checagem'}
        </span>
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}

      <div className="two">
        <section className="panel stack" aria-labelledby="legendas">
          <div className="bar" style={{ marginBottom: 0 }}>
            <h2 id="legendas">Legendas</h2>
            <span className="spacer" />
            {phase === 'connected' ? (
              <button onClick={() => void disconnect().then(() => setPhase('idle'))}>Desconectar</button>
            ) : (
              <button className="primary" onClick={() => void connect()} disabled={phase === 'connecting'}>
                {phase === 'connecting' ? 'Conectando…' : 'Conectar à TV'}
              </button>
            )}
          </div>
          {phase === 'connected' && service && (
            <p className="small muted">
              Pareado com <strong>{service.serviceName}</strong> <span className="mock">pareamento simulado</span>
            </p>
          )}
          {phase === 'lost' && <p className="notice error">TV desconectada. Conecte de novo.</p>}
          {phase !== 'connected' && phase !== 'lost' && feed.length === 0 && (
            <p className="muted">Conecte-se à TV para acompanhar as legendas.</p>
          )}
          {phase === 'connected' && feed.length === 0 && <p className="muted">Aguardando legendas… dê play na TV.</p>}
          <ol className="feed" aria-live="polite">
            {feed.map((cue) => (
              <li key={cue.cueId}>{cue.text}</li>
            ))}
          </ol>
          <button className="primary big" onClick={() => void verify()} disabled={!service || feed.length === 0}>
            🔎 Verificar o que acabou de ser dito
          </button>
        </section>

        <section className="stack" aria-labelledby="checagens">
          <h2 id="checagens">Checagens</h2>
          {current?.status === 'processing' && (
            <p className="notice" role="status">
              Verificando o trecho…
            </p>
          )}
          {current?.status === 'erro' && (
            <p className="notice error" role="alert">
              Erro ao verificar{current.error ? `: ${current.error}` : ''}.{' '}
              <button onClick={() => void verify()}>Tentar de novo</button>
            </p>
          )}
          {current?.status === 'done' && cards.filter((c) => c.claim.windowKey === latest).length === 0 && current.claimCount === 0 && (
            <p className="notice" role="status">
              Nenhuma afirmação checável neste trecho.
            </p>
          )}
          {cards.length === 0 && !current && <p className="muted">Toque em “Verificar” quando ouvir uma afirmação.</p>}
          <div className="cards">
            {cards.map((item) => (
              <VerdictCard key={item.claim.id} item={item} />
            ))}
          </div>
          <p className="small muted">
            Vereditos da IA ficam como “provisório” até um checador humano confirmar.
          </p>
        </section>
      </div>
    </main>
  );
}
