import { Module, type OnModuleInit } from '@nestjs/common';
import { buildImsc1, type CaptionMessage } from '@checagem/shared';
import { parseFrame } from '../realtime/raw-data.js';
import { WsRouter } from '../realtime/ws-router.service.js';
import { CaptionsService } from './captions.service.js';
import { StreamsService } from './streams.service.js';
import { Tv3Controller } from './tv3.controller.js';

@Module({
  controllers: [Tv3Controller],
  providers: [CaptionsService, StreamsService],
  exports: [CaptionsService],
})
export class Tv3Module implements OnModuleInit {
  constructor(
    private readonly router: WsRouter,
    private readonly captions: CaptionsService,
    private readonly streams: StreamsService,
  ) {}

  onModuleInit(): void {
    // Each new cue goes to every open caption stream as an IMSC1 document.
    this.captions.onCue((cue) => {
      const message: CaptionMessage = { type: 'cue', cueId: cue.id, begin: cue.begin, end: cue.end, imsc1: buildImsc1(cue) };
      this.streams.broadcast(message);
    });

    // The companion's caption stream: ws://<host>/tv3/stream/<handle>.
    this.router.route(/^\/tv3\/stream\/([A-Za-z0-9_-]+)$/, (socket, match) => this.streams.attach(match[1], socket));

    // The TV page reports its playback position here (stands in for the receiver's own clock).
    this.router.route(/^\/tv3\/position$/, (socket) => {
      socket.on('message', (data) => {
        const m = parseFrame(data) as { type?: unknown; t?: unknown } | undefined;
        if (m?.type === 'position' && typeof m.t === 'number') this.captions.reportPosition(m.t);
      });
    });
  }
}
