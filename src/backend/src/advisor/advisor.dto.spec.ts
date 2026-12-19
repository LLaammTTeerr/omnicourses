import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ADVISOR_LIMITS, type AskDto, checkConversation } from './advisor.dto.js';

const dto = (...messages: { role: 'user' | 'assistant'; content: string }[]): AskDto => ({ language: 'en', messages }) as AskDto;

describe('checkConversation (ADR 0016 limits)', () => {
  it('measures a question after NFKC: one U+FDFA becomes 18 characters', () => {
    const question = `${'ﷺ'.repeat(1900)} How many credits?`;
    expect(question.length).toBeLessThanOrEqual(ADVISOR_LIMITS.userMessageLength);
    expect(() => checkConversation(dto({ role: 'user', content: question }))).toThrow(BadRequestException);
  });

  it('refuses a message of invisible characters only', () => {
    expect(() => checkConversation(dto({ role: 'user', content: '​​​' }))).toThrow('no visible text');
    expect(() => checkConversation(dto({ role: 'assistant', content: '⁦⁩' }, { role: 'user', content: 'How many credits?' }))).toThrow('no visible text');
  });

  it('accepts a question at the limit', () => {
    expect(() => checkConversation(dto({ role: 'user', content: 'a'.repeat(ADVISOR_LIMITS.userMessageLength) }))).not.toThrow();
  });

  it('refuses a question one character over its limit, and names that limit', () => {
    const over = 'a'.repeat(ADVISOR_LIMITS.userMessageLength + 1);
    expect(() => checkConversation(dto({ role: 'user', content: over }))).toThrow(`A question has at most ${ADVISOR_LIMITS.userMessageLength} characters`);
    expect(() => checkConversation(dto({ role: 'user', content: over }, { role: 'assistant', content: 'Hi' }, { role: 'user', content: 'How many credits?' }))).toThrow(
      `A question has at most ${ADVISOR_LIMITS.userMessageLength} characters`,
    );
  });

  it('accepts an earlier answer longer than a question, up to its own limit', () => {
    const answer = 'a'.repeat(ADVISOR_LIMITS.assistantMessageLength);
    expect(() => checkConversation(dto({ role: 'user', content: 'Hi' }, { role: 'assistant', content: answer }, { role: 'user', content: 'How many credits?' }))).not.toThrow();
  });

  it('refuses an earlier answer one character over its limit, and names that limit', () => {
    const answer = 'a'.repeat(ADVISOR_LIMITS.assistantMessageLength + 1);
    expect(() => checkConversation(dto({ role: 'assistant', content: answer }, { role: 'user', content: 'How many credits?' }))).toThrow(
      `An earlier answer has at most ${ADVISOR_LIMITS.assistantMessageLength} characters`,
    );
  });

  it('accepts a conversation of exactly the total limit and refuses one character more', () => {
    const fullAnswers = Math.floor((ADVISOR_LIMITS.totalLength - ADVISOR_LIMITS.userMessageLength) / ADVISOR_LIMITS.assistantMessageLength);
    const rest = ADVISOR_LIMITS.totalLength - ADVISOR_LIMITS.userMessageLength - fullAnswers * ADVISOR_LIMITS.assistantMessageLength;
    const conversation = (extra: number) =>
      dto(
        ...Array.from({ length: fullAnswers }, () => ({ role: 'assistant' as const, content: 'a'.repeat(ADVISOR_LIMITS.assistantMessageLength) })),
        { role: 'assistant', content: 'a'.repeat(rest + extra) },
        { role: 'user', content: 'a'.repeat(ADVISOR_LIMITS.userMessageLength) },
      );
    expect(rest + 1).toBeLessThanOrEqual(ADVISOR_LIMITS.assistantMessageLength);
    expect(() => checkConversation(conversation(0))).not.toThrow();
    expect(() => checkConversation(conversation(1))).toThrow('The conversation is too long; start a new one');
  });
});
