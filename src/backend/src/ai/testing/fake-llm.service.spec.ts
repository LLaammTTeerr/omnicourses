import { describe, expect, it } from 'vitest';
import { AI_REASONS, AiUnavailableError } from '../ai-unavailable.error.js';
import type { ChatEvent } from '../llm.service.js';
import { FakeLlmService } from './fake-llm.service.js';

const toolStep = { tool: 'missing', args: {} };
const context = { userId: '00000000-0000-4000-8000-000000000001', feature: 'test' };

async function answerOf(llm: FakeLlmService): Promise<string | undefined> {
  const events: ChatEvent[] = [];
  for await (const event of llm.chat({ context, instructions: '', messages: [] })) events.push(event);
  return events.flatMap((event) => (event.type === 'done' ? [event.text] : []))[0];
}

describe('FakeLlmService', () => {
  it('never answers a chat with a turn scripted for the next one', async () => {
    const llm = new FakeLlmService().replyChat(toolStep).replyChat({ text: 'second' });

    await expect(answerOf(llm)).rejects.toThrow('no scripted turn left');
    await expect(answerOf(llm)).resolves.toBe('second');
  });

  it('drops what a chat left of its script', async () => {
    const llm = new FakeLlmService().replyChat({ text: 'first' }, { text: 'unused' }).replyChat({ text: 'second' });

    await expect(answerOf(llm)).resolves.toBe('first');
    await expect(answerOf(llm)).resolves.toBe('second');
  });

  it('fails every chat after failWith', async () => {
    const llm = new FakeLlmService().failWith(AI_REASONS.timedOut);
    const timedOut = new AiUnavailableError(AI_REASONS.timedOut);

    await expect(answerOf(llm)).rejects.toThrow(timedOut);
    await expect(answerOf(llm)).rejects.toThrow(timedOut);
  });
});
