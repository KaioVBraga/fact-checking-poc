import { Controller, Delete, Get, Headers, Logger, Param } from '@nestjs/common';
import type { CurrentService, StreamHandle } from '@checagem/shared';
import { CaptionsService } from './captions.service.js';
import { StreamsService } from './streams.service.js';
import { CURRENT_SERVICE, MEDIA_ALIASES } from './tv3.config.js';
import { Tv3Exception } from './tv3-error.js';

/**
 * Mock of the TV 3.0 WebServices routes a companion app uses (ABNT NBR 25608 Annex C).
 * Pairing, the accessToken and the broadcaster's bind-token are NOT checked here:
 * they are explained in the talk and simulated.
 */
@Controller('tv3/current-service')
export class Tv3Controller {
  private readonly logger = new Logger(Tv3Controller.name);
  private warnedAboutAuth = false;

  constructor(
    private readonly captions: CaptionsService,
    private readonly streams: StreamsService,
  ) {}

  /** §C.6.3.1 — the DTV service selected right now. */
  @Get()
  currentService(): CurrentService {
    this.requireService();
    return CURRENT_SERVICE;
  }

  /** §C.6.6.5 — access to a single media stream. Only `captions` is relayed. */
  @Get('stream/:alias')
  stream(@Param('alias') alias: string, @Headers() headers: Record<string, string | undefined>): StreamHandle {
    this.noteMockedAuth(headers);
    if (!(MEDIA_ALIASES as readonly string[]).includes(alias)) throw new Tv3Exception(101, 'alias');
    if (alias !== 'captions') throw new Tv3Exception(200);
    this.requireService();
    const handle = this.streams.open();
    const host = headers.host ?? 'localhost';
    const scheme = headers['x-forwarded-proto'] === 'https' ? 'wss' : 'ws';
    return { handle, url: `${scheme}://${host}/tv3/stream/${handle}` };
  }

  /** §C.6.6.7 — release a stream resource. */
  @Delete('stream/:handle')
  release(@Param('handle') handle: string): Record<string, never> {
    if (!this.streams.release(handle)) throw new Tv3Exception(305);
    return {};
  }

  private requireService(): void {
    if (!this.captions.loaded) throw new Tv3Exception(300);
  }

  private noteMockedAuth(headers: Record<string, string | undefined>): void {
    if (this.warnedAboutAuth) return;
    this.warnedAboutAuth = true;
    const sent = ['authorization', 'bind-token'].filter((h) => headers[h]);
    this.logger.debug(`Autorização simulada (accessToken/bind-token não verificados); recebidos: ${sent.join(', ') || 'nenhum'}`);
  }
}
