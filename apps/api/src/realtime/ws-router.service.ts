import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Injectable, Logger, type BeforeApplicationShutdown, type OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer, type WebSocket } from 'ws';

type Handler = (socket: WebSocket, match: RegExpExecArray, request: IncomingMessage) => void;

/**
 * Routes WebSocket upgrades on Nest's own HTTP server by path. TV 3.0 hands out a
 * fresh `ws://<host>/<id>` per stream handle (§C.6.6.5), so paths are patterns,
 * which fixed-path gateways cannot express.
 */
@Injectable()
export class WsRouter implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(WsRouter.name);
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly routes: { pattern: RegExp; handler: Handler }[] = [];

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  /** Registers a handler for upgrade requests whose path matches `pattern`. */
  route(pattern: RegExp, handler: Handler): void {
    this.routes.push({ pattern, handler });
  }

  onApplicationBootstrap(): void {
    const server = this.adapterHost.httpAdapter.getHttpServer() as import('node:http').Server;
    server.on('upgrade', this.onUpgrade);
  }

  beforeApplicationShutdown(): void {
    for (const client of this.wss.clients) client.terminate();
    this.wss.close();
  }

  private readonly onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    for (const { pattern, handler } of this.routes) {
      const match = pattern.exec(path);
      if (!match) continue;
      this.wss.handleUpgrade(request, socket, head, (ws) => handler(ws, match, request));
      return;
    }
    this.logger.warn(`WebSocket recusado: caminho desconhecido ${path}`);
    socket.destroy();
  };
}
