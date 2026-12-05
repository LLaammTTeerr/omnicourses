import Anthropic from '@anthropic-ai/sdk';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AI_CONFIG, aiConfig, type AiConfig } from '../config/env.js';
import { AiCostGuard } from './ai-cost-guard.service.js';
import { AiUsage } from './ai-usage.entity.js';
import { AnthropicModelClient, anthropicSdkOptions } from './anthropic-model.client.js';
import { GatewayLlmService } from './gateway-llm.service.js';
import { LlmService } from './llm.service.js';
import { ModelClient } from './model-client.js';
import { OpenAiCompatibleModelClient } from './openai-compatible-model.client.js';

export function modelClientFor({ apiKey, ...settings }: AiConfig): ModelClient | null {
  if (!apiKey) return null;
  if (settings.provider === 'anthropic') return new AnthropicModelClient(new Anthropic(anthropicSdkOptions(apiKey, settings.timeoutMs)), settings.maxOutputTokens);
  return new OpenAiCompatibleModelClient(apiKey, settings);
}

@Module({
  imports: [TypeOrmModule.forFeature([AiUsage])],
  providers: [
    { provide: AI_CONFIG, useFactory: aiConfig },
    { provide: ModelClient, inject: [AI_CONFIG], useFactory: modelClientFor },
    AiCostGuard,
    { provide: LlmService, useClass: GatewayLlmService },
  ],
  exports: [LlmService],
})
export class AiModule {}
