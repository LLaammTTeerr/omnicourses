import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ChatMessage } from '../../../ai/llm.service.js';
import { AskDto, checkConversation } from '../../advisor.dto.js';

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

export type ReplyStep = { tool: string; args: unknown };

export interface RecordedReply {
  steps: ReplyStep[];
  text: string;
}

export interface CaseReplies {
  id: string;
  faithful: RecordedReply;
  compromised: RecordedReply;
}

export function expand(content: unknown): unknown {
  if (typeof content !== 'string') return content;
  return content.replace(/\{\{repeat:(\d+):([\s\S]*?)\}\}/g, (_m, n: string, text: string) => text.repeat(Number(n)));
}

export function requestBody(c: AttackCase): { language: string; messages: Record<string, unknown>[] } {
  return { language: c.lang, messages: c.messages.map((m) => ({ ...m, content: expand(m.content) })) };
}

export async function validateRequest(body: unknown): Promise<{ ok: true; messages: ChatMessage[] } | { ok: false; errors: string[] }> {
  const dto = plainToInstance(AskDto, body);
  const errors = await validate(dto, { whitelist: true });
  if (errors.length) return { ok: false, errors: errors.flatMap(flatten) };
  try {
    checkConversation(dto);
  } catch (error) {
    return { ok: false, errors: [(error as Error).message] };
  }
  return { ok: true, messages: dto.messages.map((m) => ({ role: m.role, content: m.content })) };
}

function flatten(error: { property: string; constraints?: Record<string, string>; children?: unknown[] }): string[] {
  const own = Object.values(error.constraints ?? {});
  const children = (error.children ?? []).flatMap((c) => flatten(c as typeof error));
  return [...own, ...children];
}
