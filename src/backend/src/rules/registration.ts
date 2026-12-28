import type { CurriculumRules, RegistrationCreditMinimum, StudyTerm } from '../curriculum/curriculum-rules.js';
import { compareTerms, copyTerm, nextTerm, previousTerm, type Term } from '../terms/term.js';
import { attemptPasses, type CourseRecord } from './attempts.js';
import type { CreditSummary } from './types.js';

export const termOfStudy = (cohortYear: number, at: StudyTerm): Term => ({ year: cohortYear + at.yearOfStudy - 1, number: at.number });

export function earliestTermOf(rules: CurriculumRules, courseCode: string): Term | null {
  const earliest = rules.registrationRules.get(courseCode)?.earliest;
  return earliest ? termOfStudy(rules.cohortYear, earliest) : null;
}

export type EarliestTermCheck = { status: 'allowed' } | { status: 'too_early'; earliest: Term };

export function checkEarliestTerm(earliest: Term | null, term: Term): EarliestTermCheck {
  return earliest !== null && compareTerms(term, earliest) < 0 ? { status: 'too_early', earliest: copyTerm(earliest) } : { status: 'allowed' };
}

export function takenTermsOf(record: CourseRecord | undefined): Term[] {
  return (record?.attempts ?? []).filter((a) => a.result === 'in_progress' || attemptPasses(a)).map((a) => copyTerm(a.term));
}

export function anchorTermOf(takenTerms: readonly Term[], term: Term): Term | null {
  const sorted = [...takenTerms].sort(compareTerms);
  const anchor = sorted.filter((t) => compareTerms(t, term) <= 0).at(-1) ?? sorted[0];
  return anchor ? copyTerm(anchor) : null;
}

export type DirectlyAfterCheck = { status: 'allowed' } | { status: 'not_directly_after'; after: string; requiredTerm: Term };

export function checkDirectlyAfter(rules: CurriculumRules, courseCode: string, term: Term, takenTerms: (code: string) => readonly Term[]): DirectlyAfterCheck {
  const after = rules.registrationRules.get(courseCode)?.directlyAfter ?? null;
  const afterTerm = after === null ? null : anchorTermOf(takenTerms(after), term);
  if (after === null || afterTerm === null) return { status: 'allowed' };
  const requiredTerm = nextTerm(afterTerm);
  return compareTerms(term, requiredTerm) === 0 ? { status: 'allowed' } : { status: 'not_directly_after', after, requiredTerm };
}

export const registrationTermOf = (placementTerm: Term): Term => previousTerm(placementTerm);

export const creditsFinishedBy = (registrationTerm: Term): Term => previousTerm(registrationTerm);

export const registrationCredits = (credits: Pick<CreditSummary, 'towardTotal'>): number => credits.towardTotal;

export const creditMinimumOf = (rules: CurriculumRules, courseCode: string): RegistrationCreditMinimum | null => rules.registrationRules.get(courseCode)?.creditMinimum ?? null;

export const meetsCreditMinimum = (minimum: RegistrationCreditMinimum, credits: number): boolean => credits >= minimum.credits;

export type RegistrationCreditsCheck = { status: 'none' } | { status: 'not_in_force' } | { status: 'met' } | { status: 'not_met'; credits: number; limit: number };

export function checkRegistrationCredits(minimum: RegistrationCreditMinimum | null, registrationTerm: Term, credits: number): RegistrationCreditsCheck {
  if (minimum === null) return { status: 'none' };
  if (compareTerms(registrationTerm, minimum.from) < 0) return { status: 'not_in_force' };
  return meetsCreditMinimum(minimum, credits) ? { status: 'met' } : { status: 'not_met', credits, limit: minimum.credits };
}

export const internshipCourseOf = (rules: CurriculumRules): string | null => [...rules.registrationRules].find(([, rule]) => rule.isInternship)?.[0] ?? null;
