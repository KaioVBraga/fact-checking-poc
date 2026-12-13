import { Global, Module } from '@nestjs/common';
import { WsRouter } from './ws-router.service.js';

@Global()
@Module({ providers: [WsRouter], exports: [WsRouter] })
export class RealtimeModule {}
