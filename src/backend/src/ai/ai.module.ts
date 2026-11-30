import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AI_CONFIG, aiConfig, type AiConfig } from '../config/env.js';
import { AiCostGuard } from './ai-cost-guard.service.js';
import { AiUsage } from './ai-usage.entity.js';
import { GatewayLlmService } from './gateway-llm.service.js';
import { LlmService } from './llm.service.js';
import { ModelClient } from './model-client.js';
import { OpenAiCompatibleModelClient } from './openai-compatible-model.client.js';

@Module({
  imports: [TypeOrmModule.forFeature([AiUsage])],
  providers: [
    { provide: AI_CONFIG, useFactory: aiConfig },
    {
      provide: ModelClient,
      inject: [AI_CONFIG],
      useFactory: ({ apiKey, ...settings }: AiConfig): ModelClient | null => (apiKey ? new OpenAiCompatibleModelClient(apiKey, settings) : null),
    },
    AiCostGuard,
    { provide: LlmService, useClass: GatewayLlmService },
  ],
  exports: [LlmService],
})
export class AiModule {}
