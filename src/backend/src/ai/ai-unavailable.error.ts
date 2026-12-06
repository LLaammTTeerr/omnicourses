import { ServiceUnavailableException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import type { ModelUsage } from './model-client.js';

export const AI_REASONS = {
  unavailable: 'AI is unavailable',
  notConfigured: 'AI is not configured',
  switchedOff: 'AI is switched off on this server',
  creditUsedUp: 'AI credit is used up',
  busy: 'The AI provider is busy, try again shortly',
  timedOut: 'The AI provider timed out',
  providerFailed: 'The AI provider failed',
  unusableReply: 'The model returned an unusable reply',
  streamEndedEarly: 'The model stream ended early',
  dailyLimit: 'Daily AI limit reached, try again tomorrow',
  toolLimit: 'The model called too many tools',
} as const;

export class AiUnavailableError extends ServiceUnavailableException {
  readonly billed: boolean;
  readonly usage?: ModelUsage;

  constructor(
    readonly reason: string = AI_REASONS.unavailable,
    options: { billed?: boolean; usage?: ModelUsage } = {},
  ) {
    super({ statusCode: 503, code: 'ai_unavailable', message: reason });
    this.billed = options.billed ?? true;
    this.usage = options.usage;
  }
}

export class AiUnavailableDto {
  @ApiProperty({ example: 503 })
  statusCode!: number;

  @ApiProperty({ example: 'ai_unavailable' })
  code!: string;

  @ApiProperty({ example: AI_REASONS.unavailable })
  message!: string;
}
