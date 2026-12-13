import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { WebSocket } from 'ws';

/** Open caption-stream handles (§C.6.6.5) and the sockets attached to each. */
@Injectable()
export class StreamsService {
  private readonly handles = new Map<string, Set<WebSocket>>();

  open(): string {
    const handle = randomBytes(8).toString('hex');
    this.handles.set(handle, new Set());
    return handle;
  }

  has(handle: string): boolean {
    return this.handles.has(handle);
  }

  /** Attaches a socket to a handle; an unknown handle closes it with 4004. */
  attach(handle: string, socket: WebSocket): void {
    const sockets = this.handles.get(handle);
    if (!sockets) {
      socket.close(4004, 'handle desconhecido');
      return;
    }
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  }

  /** Releases a handle (§C.6.6.7), closing its sockets. False if unknown. */
  release(handle: string): boolean {
    const sockets = this.handles.get(handle);
    if (!sockets) return false;
    this.handles.delete(handle);
    for (const socket of sockets) socket.close(1000, 'liberado');
    return true;
  }

  broadcast(message: unknown): void {
    const data = JSON.stringify(message);
    for (const sockets of this.handles.values()) {
      for (const socket of sockets) if (socket.readyState === socket.OPEN) socket.send(data);
    }
  }
}
