import { Module } from '@nestjs/common';
import { RealtimeModule } from './realtime/realtime.module.js';
import { Tv3Module } from './tv3/tv3.module.js';

@Module({
  imports: [RealtimeModule, Tv3Module],
})
export class AppModule {}
