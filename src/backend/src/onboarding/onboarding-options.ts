import { compareTerms, currentTerm, LAST_TERM_NUMBER, Term, termLabel } from '../terms/term.js';

export type OfferedCohorts = ReadonlyMap<string, readonly number[]>;

export function offeredCohortProblem(offered: OfferedCohorts, program: string, cohort: number): string | null {
  const cohorts = offered.get(program);
  if (offered.size === 0) return 'program must be null: no program has an offered cohort yet';
  if (!cohorts) return `program must be one of: ${[...offered.keys()].join(', ')}, or null`;
  return cohorts.includes(cohort) ? null : `cohort must be one of ${cohorts.join(', ')} for ${program}`;
}

export const NO_INTERNSHIP = 'none';

export const GOAL_TERM_FIELDS = ['targetGraduationTerm', 'internshipTerm'] as const;

export type GoalTermAnswer = Term | typeof NO_INTERNSHIP | null;

export const goalTermOf = (answer: GoalTermAnswer | undefined): Term | null => (answer && answer !== NO_INTERNSHIP ? answer : null);

export const YEARS_AHEAD = 8;

export function goalTermWindow(vietnamDay: string): { first: Term; last: Term } {
  const first = currentTerm(vietnamDay);
  return { first, last: { year: first.year + YEARS_AHEAD, number: LAST_TERM_NUMBER } };
}

export function isInGoalTermWindow(term: Term, vietnamDay: string): boolean {
  const { first, last } = goalTermWindow(vietnamDay);
  return compareTerms(term, first) >= 0 && compareTerms(term, last) <= 0;
}

export function goalTermProblem(field: string, vietnamDay: string): string {
  const { first, last } = goalTermWindow(vietnamDay);
  return `${field} must be from ${termLabel(first)} (the current term) to ${termLabel(last)}`;
}
