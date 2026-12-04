import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { OnboardingController } from './onboarding.controller.js';
import type { OnboardingDto } from './onboarding.dto.js';
import { OnboardingService } from './onboarding.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const answers = { program: 'APCS', cohort: 2024, finished: true } as OnboardingDto;

function setup() {
  const onboarding = { answersFor: vi.fn().mockResolvedValue(answers), save: vi.fn().mockResolvedValue(answers) };
  return { onboarding, controller: new OnboardingController(onboarding as unknown as OnboardingService) };
}

describe('OnboardingController', () => {
  it('returns the saved answers of the signed-in user', async () => {
    const { onboarding, controller } = setup();
    await expect(controller.get(user)).resolves.toBe(answers);
    expect(onboarding.answersFor).toHaveBeenCalledWith(user.id);
  });

  it('saves the answers of the signed-in user and returns what was saved', async () => {
    const { onboarding, controller } = setup();
    await expect(controller.save(user, answers)).resolves.toBe(answers);
    expect(onboarding.save).toHaveBeenCalledWith(user.id, answers);
  });

  it('passes a save failure on to the caller', async () => {
    const { onboarding, controller } = setup();
    onboarding.save.mockRejectedValueOnce(new Error('db down'));
    await expect(controller.save(user, answers)).rejects.toThrow('db down');
  });
});
