import { Global, Module } from '@nestjs/common';
import { AI_CLIENT } from './ai-client.js';
import { UnavailableAiClient } from './unavailable-ai.client.js';

@Global()
@Module({
  providers: [{ provide: AI_CLIENT, useFactory: () => new UnavailableAiClient() }],
  exports: [AI_CLIENT],
})
export class AiModule {}
