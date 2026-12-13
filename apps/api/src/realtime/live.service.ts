import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { WebSocket } from 'ws';
import type { LiveMessage } from '@checagem/shared';
import { WsRouter } from './ws-router.service.js';

/** The provider's push channel, `ws://<host>/v1/live`: verification changes for every client. */
@Injectable()
export class LiveService implements OnModuleInit {
  private readonly sockets = new Set<WebSocket>();

  constructor(private readonly router: WsRouter) {}

  onModuleInit(): void {
    this.router.route(/^\/v1\/live$/, (socket) => {
      this.sockets.add(socket);
      socket.on('close', () => this.sockets.delete(socket));
    });
  }

  broadcast(message: LiveMessage): void {
    const data = JSON.stringify(message);
    for (const socket of this.sockets) if (socket.readyState === socket.OPEN) socket.send(data);
  }
}
