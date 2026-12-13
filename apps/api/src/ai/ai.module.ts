import { Global, Module } from '@nestjs/common';
import { AI_CLIENT } from './ai-client.js';
import { AnthropicAiClient } from './anthropic-ai.client.js';

/** Binds the real Claude client. Tests override AI_CLIENT; the app never does. */
@Global()
@Module({
  providers: [{ provide: AI_CLIENT, useFactory: () => new AnthropicAiClient() }],
  exports: [AI_CLIENT],
})
export class AiModule {}
