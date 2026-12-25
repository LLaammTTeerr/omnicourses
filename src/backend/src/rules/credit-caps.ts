import { groupBy } from '../common/collections.js';
import type { TrainingType } from '../curriculum/curriculum-rules.js';
import { compareTerms, copyTerm, type Term, termKey } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import type { CountedLink } from './coverage.js';
import { CITATIONS } from './types.js';

export const TERM_KINDS = ['main', 'summer'] as const;
export type TermKind = (typeof TERM_KINDS)[number];

const STANDARD_SUMMER_TERM_NUMBER = 3;

export function termKind(trainingType: TrainingType | null, number: Term['number']): TermKind | null {
  if (trainingType === null) return null;
  return trainingType === 'standard' && number === STANDARD_SUMMER_TERM_NUMBER ? 'summer' : 'main';
}

export interface CreditCaps {
  min: number | null;
  max: number;
}

export interface CapScope {
  trainingType: TrainingType | null;
  cohortYear: number;
}

const THREE_MAIN_TERM_CAPS: CreditCaps = { min: 10, max: 22 };
const STANDARD_MAIN_TERM_CAPS: CreditCaps = { min: 14, max: 25 };
const STANDARD_SUMMER_TERM_CAPS: CreditCaps = { min: null, max: 12 };

const LETTER_1856_MINIMUMS: Partial<Record<TrainingType, number>> = { advanced: 9, high_quality: 8 };
const LETTER_1856_LAST_COHORT = 2025;
const LETTER_1856_FIRST_TERM: Term = { year: 2026, number: 1 };

function letter1856Minimum({ trainingType, cohortYear }: CapScope, term: Term): number | null {
  const applies = trainingType !== null && cohortYear <= LETTER_1856_LAST_COHORT && compareTerms(term, LETTER_1856_FIRST_TERM) >= 0;
  return applies ? (LETTER_1856_MINIMUMS[trainingType] ?? null) : null;
}

function regulationCaps(trainingType: TrainingType, kind: TermKind): CreditCaps {
  if (trainingType !== 'standard') return { ...THREE_MAIN_TERM_CAPS };
  return kind === 'main' ? { ...STANDARD_MAIN_TERM_CAPS } : { ...STANDARD_SUMMER_TERM_CAPS };
}

export const mainTermMaximum = (trainingType: TrainingType): number => regulationCaps(trainingType, 'main').max;

export function creditCaps(scope: CapScope & { trainingType: TrainingType }, term: Term): CreditCaps {
  const caps = regulationCaps(scope.trainingType, termKind(scope.trainingType, term.number)!);
  return { ...caps, min: letter1856Minimum(scope, term) ?? caps.min };
}

export const minimumCitation = (scope: CapScope, term: Term): string =>
  letter1856Minimum(scope, term) === null ? CITATIONS.creditCaps : CITATIONS.letter1856TermMinimum;

export interface TermLoadRange extends CreditCaps {
  term: Term;
  minimumCitation: string;
  maximumCitation: string;
}

export function termLoadRange(scope: CapScope, term: Term): TermLoadRange | null {
  const { trainingType } = scope;
  if (trainingType === null) return null;
  const { min, max } = creditCaps({ ...scope, trainingType }, term);
  return { term: copyTerm(term), min, max, minimumCitation: minimumCitation(scope, term), maximumCitation: CITATIONS.creditCaps };
}

export interface LoadCourse {
  credits: number;
  excludedFromMinimum?: boolean;
}

export const loadCourseOf = (placed: ReadonlyMap<string, CountedLink>, courseCode: string, credits: number): LoadCourse => ({
  credits,
  excludedFromMinimum: placed.get(courseCode)?.course.countsTowardTotal === false,
});

export const countsInTermLoad = (entry: TranscriptEntry): boolean => entry.result !== 'exempt';

export const everyRowExempt = (courseRows: readonly TranscriptEntry[]): boolean => courseRows.every((e) => !countsInTermLoad(e));

export const sitting = (courseCode: string, term: Term): string => `${courseCode}@${termKey(term)}`;

export function exemptSittings(rows: readonly TranscriptEntry[]): Set<string> {
  const rowsBySitting = groupBy(rows, (e) => sitting(e.courseCode, e.term));
  return new Set([...rowsBySitting].filter(([, sittingRows]) => everyRowExempt(sittingRows)).map(([key]) => key));
}

export const CAP_RULES = ['below_minimum', 'above_maximum'] as const;
export type CapRule = (typeof CAP_RULES)[number];

export const PETITION_NOTE = `Allowed by a petition that the faculty supports and the Rector approves (${CITATIONS.capPetition}).`;
export const BELOW_MINIMUM_WARNING = `Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves (${CITATIONS.capPetition}).`;
const ROUTE_OF_RULE: Record<CapRule, string> = { below_minimum: BELOW_MINIMUM_WARNING, above_maximum: PETITION_NOTE };

export interface CapViolation {
  rule: CapRule;
  credits: number;
  limit: number;
  citation: string;
  petition: string;
}

export interface TermLoadCheck {
  kind: TermKind | null;
  credits: number;
  caps: CreditCaps | null;
  violations: CapViolation[];
}

const sumCredits = (courses: readonly LoadCourse[]): number => courses.reduce((sum, c) => sum + c.credits, 0);

const capViolation = (rule: CapRule, credits: number, limit: number, citation: string): CapViolation => ({
  rule,
  credits,
  limit,
  citation,
  petition: ROUTE_OF_RULE[rule],
});

export function checkTermLoad(scope: CapScope, term: Term, courses: readonly LoadCourse[]): TermLoadCheck {
  const { trainingType } = scope;
  const credits = sumCredits(courses);
  const kind = termKind(trainingType, term.number);
  if (trainingType === null || kind === null) return { kind, credits, caps: null, violations: [] };
  const caps = creditCaps({ ...scope, trainingType }, term);
  const violations: CapViolation[] = [];
  const towardMinimum = trainingType === 'standard' ? sumCredits(courses.filter((c) => !c.excludedFromMinimum)) : credits;
  if (caps.min !== null && towardMinimum < caps.min) violations.push(capViolation('below_minimum', towardMinimum, caps.min, minimumCitation(scope, term)));
  if (credits > caps.max) violations.push(capViolation('above_maximum', credits, caps.max, CITATIONS.creditCaps));
  return { kind, credits, caps, violations };
}
