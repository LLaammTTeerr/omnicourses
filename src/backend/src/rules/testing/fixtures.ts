import type { CourseRegistrationRule, CurriculumRuleCourse, CurriculumRuleGroup, CurriculumRules } from '../../curriculum/curriculum-rules.js';
import type { Term } from '../../terms/term.js';
import type { TranscriptEntry, TranscriptResult } from '../../transcript/transcript-entry.js';

export function course(code: string, credits: number, flags: Partial<Pick<CurriculumRuleCourse, 'countsTowardTotal' | 'countsTowardGpa'>> = {}): CurriculumRuleCourse {
  return { code, nameVi: `Học phần ${code}`, nameEn: null, credits, countsTowardTotal: true, countsTowardGpa: true, ...flags };
}

export function group(
  id: string,
  kind: CurriculumRuleGroup['kind'],
  required: number | null,
  courses: CurriculumRuleCourse[],
  overflowToGroupId: string | null = null,
): CurriculumRuleGroup {
  return {
    id,
    name: `Group ${id}`,
    nameEn: null,
    kind,
    creditsTotal: kind === 'compulsory' ? required : null,
    creditsTotalMin: kind === 'elective' ? required : null,
    overflowToGroupId,
    options: [],
    courses,
  };
}

const registrationRule = (fields: Partial<CourseRegistrationRule>): CourseRegistrationRule => ({ earliest: null, creditMinimum: null, isInternship: false, directlyAfter: null, ...fields });

export function zzRegistrationRules(): Map<string, CourseRegistrationRule> {
  const graduationProject = { earliest: { yearOfStudy: 2, number: 2 } } as const;
  return new Map([
    ['ZZB2', registrationRule({ earliest: { yearOfStudy: 1, number: 3 }, isInternship: true })],
    ['ZZT1', registrationRule(graduationProject)],
    ['ZZT2', registrationRule(graduationProject)],
    ['ZZT3', registrationRule({ directlyAfter: 'ZZT2' })],
  ]);
}

export function zzCurriculum(overrides: Partial<CurriculumRules> = {}): CurriculumRules {
  return {
    programCode: 'ZZPROG',
    trainingType: 'advanced',
    cohortYear: 2024,
    curriculumCode: 'ZZPROG2024',
    totalCreditsMin: 38,
    groups: [
      group('a-bb', 'compulsory', 8, [course('ZZA1', 4), course('ZZA2', 4)]),
      group('a-tc', 'elective', 4, [course('ZZAT1', 4), course('ZZAT2', 4), course('ZZAT3', 4)], 'c'),
      group('b', 'elective', 4, [course('ZZB1', 4), course('ZZB2', 4)]),
      group('c', 'elective', null, [course('ZZC1', 4), course('ZZC2', 4), course('ZZC3', 4)]),
      group('non', 'compulsory', 4, [course('ZZN1', 4), course('ZZPE1', 2, { countsTowardTotal: false, countsTowardGpa: false })]),
      group('tn', 'elective', 10, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]),
    ],
    combinedMinimums: [{ id: 'bc', name: 'B + C', creditsMin: 12, officialNotes: null, groupIds: ['b', 'c'] }],
    prerequisites: new Map(),
    offeringTerms: new Map(),
    registrationRules: new Map(),
    ...overrides,
  };
}

export function term(year: number, number: Term['number']): Term {
  return { year, number };
}

export function graded(code: string, credits: number, grade: number, at: Term = term(2024, 1)): TranscriptEntry {
  return { courseCode: code, courseName: `Course ${code}`, credits, result: 'graded', grade, term: at };
}

export function ungraded(code: string, credits: number, result: Exclude<TranscriptResult, 'graded'>, at: Term = term(2024, 1)): TranscriptEntry {
  return { courseCode: code, courseName: `Course ${code}`, credits, result, grade: null, term: at };
}

export function zzGraduatingTranscript(): TranscriptEntry[] {
  return [
    graded('ZZA1', 4, 8, term(2024, 1)),
    graded('ZZA2', 4, 7, term(2024, 1)),
    graded('ZZN1', 4, 9, term(2024, 1)),
    ungraded('ZZPE1', 2, 'pass', term(2024, 2)),
    graded('ZZAT1', 4, 6, term(2024, 2)),
    graded('ZZB1', 4, 7.5, term(2024, 2)),
    graded('ZZC1', 4, 8.5, term(2024, 3)),
    graded('ZZC2', 4, 5, term(2024, 3)),
    graded('ZZT1', 10, 9, term(2025, 1)),
  ];
}

export const EXPECTED_NOT_CHECKED_CONDITIONS = [
  {
    id: 'no_prosecution_or_suspension',
    kind: 'no_prosecution_or_suspension',
    subjectId: null,
    description: 'Not being prosecuted, and not serving a suspension, at the time of graduation review',
    citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.a',
    status: 'not_checked',
  },
  {
    id: 'defence_education_certificate',
    kind: 'defence_education_certificate',
    subjectId: null,
    description: 'The Giáo dục quốc phòng - An ninh certificate (passing the courses is checked with their group)',
    citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.c',
    status: 'not_checked',
  },
  {
    id: 'foreign_language_standard',
    kind: 'foreign_language_standard',
    subjectId: null,
    description: "The school's foreign-language standard",
    citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.d',
    status: 'not_checked',
  },
  {
    id: 'it_standard',
    kind: 'it_standard',
    subjectId: null,
    description: 'The IT standard set by the curriculum',
    citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.e',
    status: 'not_checked',
  },
  {
    id: 'study_time_limit',
    kind: 'study_time_limit',
    subjectId: null,
    description: 'Finishing within the maximum study time',
    citation: 'QĐ 1175/QĐ-KHTN Điều 2.7',
    status: 'not_checked',
  },
];
