'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, Film, LoaderCircle, Radio, RotateCcw, Tv } from 'lucide-react';
import type { CurrentService } from '@checagem/shared';
import { ApiError, getCurrentService } from '@/lib/api';
import { wsUrl } from '@/lib/api-url';

const VIDEO = '/media/video.mp4';
const SUBTITLES = '/media/legendas.vtt';

type MediaState = 'checking' | 'ready' | 'missing';

/**
 * The "TV": plays the real video with its real subtitles and reports its playback
 * position to the API, which stands in for the receiver extracting captions.
 */
export default function TvPlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const socket = useRef<WebSocket | null>(null);
  const [media, setMedia] = useState<MediaState>('checking');
  const [service, setService] = useState<CurrentService | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);

  const loadService = useCallback(async () => {
    try {
      setService(await getCurrentService());
      setApiError(null);
    } catch (error) {
      setApiError(error instanceof ApiError ? error.message : 'Não foi possível conectar à API');
    }
  }, []);

  useEffect(() => {
    const check = async () => {
      const [v, s] = await Promise.all([VIDEO, SUBTITLES].map((url) => fetch(url, { method: 'HEAD' }).then((r) => r.ok, () => false)));
      setMedia(v && s ? 'ready' : 'missing');
    };
    const timer = setTimeout(() => {
      void check();
      void loadService();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadService]);

  // Position channel to the mock receiver, reconnecting if the API restarts.
  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      const ws = new WebSocket(wsUrl('/tv3/position'));
      socket.current = ws;
      ws.onopen = () => setLinked(true);
      ws.onclose = () => {
        setLinked(false);
        if (!stopped) retry = setTimeout(open, 2000);
      };
    };
    open();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.current?.close();
    };
  }, []);

  const report = () => {
    const v = video.current;
    const ws = socket.current;
    if (!v || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'position', t: v.currentTime, paused: v.paused }));
  };

  return (
    <main className="watch">
      {apiError && (
        <p className="notice notice--error" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
          <CircleAlert size={18} aria-hidden />
          {apiError}
          <button className="btn btn--ghost" onClick={() => void loadService()}>
            <RotateCcw size={16} aria-hidden />
            Tentar de novo
          </button>
        </p>
      )}

      <div className="player">
        {media === 'ready' ? (
          <video
            ref={video}
            controls
            preload="metadata"
            crossOrigin="anonymous"
            onTimeUpdate={report}
            onSeeked={report}
            onPlay={report}
            onPause={report}
          >
            <source src={VIDEO} type="video/mp4" />
            <track kind="subtitles" src={SUBTITLES} srcLang="pt" label="Português" default />
          </video>
        ) : (
          <div className="player__empty" role="status">
            {media === 'checking' ? (
              <LoaderCircle className="spin" size={28} aria-label="Carregando" />
            ) : (
              <div className="stack" style={{ alignItems: 'center' }}>
                <Film size={32} aria-hidden />
                <p>
                  Coloque o vídeo e as legendas em <code>apps/web/public/media/</code> (veja o LEIA-ME dessa pasta) e
                  recarregue a página.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="watch__meta">
        <span className="avatar">
          <Tv size={20} aria-hidden />
        </span>
        <div>
          <h1>{service?.serviceName ?? 'TV'}</h1>
          <p className="small text-2">Transmissão TV 3.0 · simulada</p>
        </div>
        <span className="chip--live chip" aria-label="Ao vivo">AO VIVO</span>
        <span className="spacer" />
        <span className="chip" title="O receptor TV 3.0 é simulado pela API">
          <Radio size={16} aria-hidden />
          <span className={`dot ${linked ? 'dot--on' : ''}`} aria-hidden />
          {linked ? 'Receptor conectado' : 'Receptor desconectado'}
        </span>
      </div>

      <p className="watch__note">
        A posição do vídeo é enviada à API, que faz o papel do receptor TV 3.0 e entrega as legendas ao aplicativo
        complementar.
      </p>
    </main>
  );
}
