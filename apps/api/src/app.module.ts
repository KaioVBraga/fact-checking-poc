import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { AiModule } from './ai/ai.module.js';
import { ProviderModule } from './provider/provider.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { StoreModule } from './store/store.module.js';
import { Tv3Module } from './tv3/tv3.module.js';

@Module({
  imports: [RealtimeModule, StoreModule, AiModule, Tv3Module, ProviderModule, AdminModule],
})
export class AppModule {}
