'use client';

import { useEffect, useRef, useState } from 'react';
import type { LiveMessage } from '@checagem/shared';
import { wsUrl } from './api-url';

/** Subscribes to the provider's /v1/live channel, reconnecting every 2 s if it drops. */
export function useLive(onMessage: (message: LiveMessage) => void): boolean {
  const handler = useRef(onMessage);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    handler.current = onMessage;
  });

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const open = () => {
      socket = new WebSocket(wsUrl('/v1/live'));
      socket.onopen = () => setConnected(true);
      socket.onmessage = (event) => {
        try {
          handler.current(JSON.parse(String(event.data)) as LiveMessage);
        } catch {
          // ignore malformed frames
        }
      };
      socket.onclose = () => {
        setConnected(false);
        if (!stopped) retry = setTimeout(open, 2000);
      };
    };
    open();

    return () => {
      stopped = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, []);

  return connected;
}
