import type { OnboardingDto } from '../api-contract.generated.js';
import { requestAsUser } from '../auth/store.js';

export const NO_INTERNSHIP = 'none';

export type Onboarding = OnboardingDto;

export const NOT_STARTED: Onboarding = {
  program: null,
  cohort: null,
  targetGraduationTerm: null,
  creditsPerTerm: null,
  internshipTerm: null,
  finished: false,
};

export const fetchOnboarding = () => requestAsUser<Onboarding>('GET', '/users/me/onboarding');

export const saveOnboarding = (answers: Onboarding) => requestAsUser<Onboarding>('PUT', '/users/me/onboarding', { body: answers });
