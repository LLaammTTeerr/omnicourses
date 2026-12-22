import { PASSWORD_MIN_LENGTH } from './api.js';

export type Strength = 'short' | 'weak' | 'fair' | 'strong' | 'very-strong';

const LONG_PASSWORD_LENGTH = PASSWORD_MIN_LENGTH + 4;
const STEPS: Record<Strength, number> = { short: 0, weak: 1, fair: 2, strong: 3, 'very-strong': 4 };
const TOP_STEP = STEPS['very-strong'];
const STEP_OF_ANY_TYPING = 0.5;

export function passwordStrength(password: string): Strength {
  if (password.length < PASSWORD_MIN_LENGTH) return 'short';
  const score = 1 + Number(password.length >= LONG_PASSWORD_LENGTH) + Number(/\d/.test(password)) + Number(/[^\p{L}\d]/u.test(password));
  return (['weak', 'weak', 'fair', 'strong', 'very-strong'] as const)[score]!;
}

export function strengthFill(password: string): number {
  if (password.length === 0) return 0;
  return Math.max(STEPS[passwordStrength(password)], STEP_OF_ANY_TYPING) / TOP_STEP;
}
