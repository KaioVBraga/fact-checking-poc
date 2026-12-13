import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';
import { AppModule } from '../src/app.module.js';
import { rawToText } from '../src/realtime/raw-data.js';

export interface TestApp {
  app: INestApplication;
  http: string;
  ws: string;
  close: () => Promise<void>;
}

/** Boots the whole API on a random port. `customize` can override providers. */
export async function startApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<TestApp> {
  // Never let a test touch the real data/ folder.
  process.env.DATA_FILE ??= join(mkdtempSync(join(tmpdir(), 'api-test-')), 'store.json');
  const moduleRef = await customize(Test.createTestingModule({ imports: [AppModule] })).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address() as { port: number };
  const base = `127.0.0.1:${address.port}`;
  return { app, http: `http://${base}`, ws: `ws://${base}`, close: () => app.close() };
}

/** Opens a WebSocket and resolves once it is open. */
export function connect(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

/** Resolves with the next JSON message received on the socket. */
export function nextMessage<T = unknown>(socket: WebSocket, timeoutMs = 2000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for a message')), timeoutMs);
    socket.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(rawToText(data)) as T);
    });
  });
}

/** Collects every JSON message the socket receives, for later assertions. */
export function collect<T = unknown>(socket: WebSocket): T[] {
  const messages: T[] = [];
  socket.on('message', (data) => messages.push(JSON.parse(rawToText(data)) as T));
  return messages;
}

/** Resolves with the close code once the socket closes. */
export function closed(socket: WebSocket, timeoutMs = 2000): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for close')), timeoutMs);
    socket.once('close', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

/** Polls `check` until it returns a truthy value. */
export async function waitFor<T>(
  check: () => T | undefined | null | false | Promise<T | undefined | null | false>,
  timeoutMs = 2000,
): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
}
