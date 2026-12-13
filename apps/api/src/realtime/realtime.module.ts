import { Global, Module } from '@nestjs/common';
import { LiveService } from './live.service.js';
import { WsRouter } from './ws-router.service.js';

@Global()
@Module({ providers: [WsRouter, LiveService], exports: [WsRouter, LiveService] })
export class RealtimeModule {}
