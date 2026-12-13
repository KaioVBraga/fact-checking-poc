'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
    <div className="tv">
      <main className="page">
        <div className="bar">
          <h1>📺 {service?.serviceName ?? 'TV'}</h1>
          <span className="spacer" />
          <span className="small muted">
            <span className={`dot ${linked ? 'on' : ''}`} aria-hidden />
            {linked ? 'Receptor (simulado) conectado' : 'Receptor desconectado'}
          </span>
        </div>

        {apiError && (
          <p className="notice error" role="alert">
            {apiError}{' '}
            <button onClick={() => void loadService()}>Tentar de novo</button>
          </p>
        )}

        {media === 'missing' && (
          <p className="notice" role="status">
            Coloque o vídeo e as legendas em <code>apps/web/public/media/</code> (veja o LEIA-ME dessa pasta) e recarregue a
            página.
          </p>
        )}

        {media === 'ready' && (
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
        )}

        <p className="small muted">
          A posição do vídeo é enviada à API, que faz o papel do receptor TV 3.0 e entrega as legendas ao aplicativo
          complementar.
        </p>
      </main>
    </div>
  );
}
