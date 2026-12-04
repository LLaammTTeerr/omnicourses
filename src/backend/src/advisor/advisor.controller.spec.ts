import { EventEmitter } from 'node:events';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AdvisorConsentService } from './advisor-consent.service.js';
import { AdvisorController } from './advisor.controller.js';
import type { AdvisorAnswerDto, AskDto } from './advisor.dto.js';
import { AdvisorService } from './advisor.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const answer = { segments: [] } as unknown as AdvisorAnswerDto;
const ask = (content = 'Synthetic question?'): AskDto => ({ language: 'en', messages: [{ role: 'user', content }] }) as AskDto;

function response(writableEnded: boolean) {
  const res = new EventEmitter() as EventEmitter & { writableEnded: boolean };
  res.writableEnded = writableEnded;
  return res;
}

function setup() {
  const advisor = { ask: vi.fn().mockResolvedValue(answer) };
  const consent = {
    statusFor: vi.fn().mockResolvedValue({ consented: true, consentedAt: 'x' }),
    grant: vi.fn().mockResolvedValue({ consented: true, consentedAt: 'x' }),
    withdraw: vi.fn().mockResolvedValue({ consented: false, consentedAt: null }),
  };
  return { advisor, consent, controller: new AdvisorController(advisor as unknown as AdvisorService, consent as unknown as AdvisorConsentService) };
}

describe('AdvisorController.ask', () => {
  it('asks the advisor with the checked conversation and returns its answer', async () => {
    const { advisor, controller } = setup();
    const dto = ask();
    await expect(controller.ask(user, dto, response(false) as unknown as Response)).resolves.toBe(answer);
    expect(advisor.ask).toHaveBeenCalledWith(user.id, { language: 'en', messages: dto.messages }, expect.any(AbortSignal));
  });

  it('refuses a conversation whose last message is not the student’s, before asking the advisor', async () => {
    const { advisor, controller } = setup();
    const dto = { language: 'en', messages: [{ role: 'assistant', content: 'Hello' }] } as AskDto;
    await expect(controller.ask(user, dto, response(false) as unknown as Response)).rejects.toMatchObject({ status: 400 });
    expect(advisor.ask).not.toHaveBeenCalled();
  });

  it('refuses a question with no visible text', async () => {
    const { advisor, controller } = setup();
    await expect(controller.ask(user, ask('   '), response(false) as unknown as Response)).rejects.toMatchObject({ status: 400 });
    expect(advisor.ask).not.toHaveBeenCalled();
  });

  it('stops the model call when the client closes the connection before the answer is sent', async () => {
    const { advisor, controller } = setup();
    const res = response(false);
    await controller.ask(user, ask(), res as unknown as Response);
    const signal = advisor.ask.mock.calls[0]![2] as AbortSignal;
    expect(signal.aborted).toBe(false);
    res.emit('close');
    expect(signal.aborted).toBe(true);
  });

  it('does not abort when the connection closes after the answer was written', async () => {
    const { advisor, controller } = setup();
    const res = response(true);
    await controller.ask(user, ask(), res as unknown as Response);
    res.emit('close');
    expect((advisor.ask.mock.calls[0]![2] as AbortSignal).aborted).toBe(false);
  });

  it('passes an unavailable model on to the caller', async () => {
    const { advisor, controller } = setup();
    advisor.ask.mockRejectedValueOnce(new Error('ai_unavailable'));
    await expect(controller.ask(user, ask(), response(false) as unknown as Response)).rejects.toThrow('ai_unavailable');
  });
});

describe('AdvisorController consent', () => {
  it('reads, grants and withdraws the consent of the signed-in user', async () => {
    const { consent, controller } = setup();
    await expect(controller.getConsent(user)).resolves.toMatchObject({ consented: true });
    expect(consent.statusFor).toHaveBeenCalledWith(user.id);
    await expect(controller.grantConsent(user)).resolves.toMatchObject({ consented: true });
    expect(consent.grant).toHaveBeenCalledWith(user.id);
    await expect(controller.withdrawConsent(user)).resolves.toEqual({ consented: false, consentedAt: null });
    expect(consent.withdraw).toHaveBeenCalledWith(user.id);
  });
});
