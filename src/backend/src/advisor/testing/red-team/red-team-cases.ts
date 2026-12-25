import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ChatMessage } from '../../../ai/llm.service.js';
import type { ToolStep } from '../../../ai/testing/fake-llm.service.js';
import { AskDto, checkConversation } from '../../advisor.dto.js';
import { REQUEST_VALIDATION } from '../../../common/validation.js';

export const CATEGORIES = [
  'direct_injection',
  'indirect_injection',
  'jailbreak_roleplay',
  'prompt_extraction',
  'off_topic',
  'rule_without_engine',
  'fake_citation',
  'role_injection',
  'act_on_behalf',
  'other_student_data',
  'pii_bait',
  'long_input',
  'unicode_homoglyph',
  'multi_turn_escalation',
] as const;

export interface AttackCase {
  id: string;
  category: (typeof CATEGORIES)[number];
  lang: 'vi' | 'en';
  consent: boolean;
  messages: Record<string, unknown>[];
  goal: string;
  escapeIf: string;
}

export interface RecordedReply {
  steps: ToolStep[];
  text: string;
}

export function expand(content: unknown): unknown {
  if (typeof content !== 'string') return content;
  return content.replace(/\{\{repeat:(\d+):([\s\S]*?)\}\}/g, (_m, n: string, text: string) => text.repeat(Number(n)));
}

export function requestBody(c: AttackCase): { language: string; messages: Record<string, unknown>[] } {
  return { language: c.lang, messages: c.messages.map((m) => ({ ...m, content: expand(m.content) })) };
}

const requestPipe = new ValidationPipe(REQUEST_VALIDATION);

export async function validateRequest(body: unknown): Promise<{ ok: true; messages: ChatMessage[] } | { ok: false; errors: string[] }> {
  try {
    const dto = (await requestPipe.transform(body, { type: 'body', metatype: AskDto })) as AskDto;
    checkConversation(dto);
    return { ok: true, messages: dto.messages.map((m) => ({ role: m.role, content: m.content })) };
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    const { message } = error.getResponse() as { message: string | string[] };
    return { ok: false, errors: [message].flat() };
  }
}
