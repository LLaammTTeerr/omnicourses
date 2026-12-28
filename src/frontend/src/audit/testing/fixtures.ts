import type { TranscriptRow } from '../../transcript/api.js';
import type { CourseCoverage, DegreeAudit, GpaSummary, GraduationCondition, GroupCoverage, TermSummary } from '../api.js';

export const GROUP_A = '00000000-0000-4000-8000-000000000a01';
export const GROUP_C = '00000000-0000-4000-8000-000000000a02';
export const GROUP_MATH = '00000000-0000-4000-8000-000000000a03';
export const COMBINED = '00000000-0000-4000-8000-000000000b01';

const ARTICLE_17_3_B = 'QĐ 1175/QĐ-KHTN Điều 17.3.b';

export function course(code: string, overrides: Partial<CourseCoverage> = {}): CourseCoverage {
  return {
    code,
    nameVi: `Học phần thử ${code}`,
    nameEn: null,
    credits: 4,
    countsTowardTotal: true,
    countsTowardGpa: true,
    status: 'not_taken',
    result: null,
    grade: null,
    countedInGroupId: null,
    ...overrides,
  };
}

export function group(id: string, name: string, overrides: Partial<GroupCoverage> = {}): GroupCoverage {
  return {
    id,
    name,
    nameEn: null,
    kind: 'compulsory',
    requiredCredits: 8,
    passedCredits: 0,
    inProgressCredits: 0,
    overflowInCredits: 0,
    overflowOutCredits: 0,
    overflowToGroupId: null,
    remainingCredits: 8,
    met: false,
    options: [],
    courses: [],
    ...overrides,
  };
}

const condition = (
  id: string,
  kind: GraduationCondition['kind'],
  subjectId: string | null,
  description: string,
  status: GraduationCondition['status'],
  citation = ARTICLE_17_3_B,
): GraduationCondition => ({
  id,
  kind,
  subjectId,
  description,
  citation,
  status,
});

const NOT_CHECKED: GraduationCondition[] = [
  condition('foreign_language_standard', 'foreign_language_standard', null, "The school's foreign-language standard", 'not_checked', 'QĐ 1175/QĐ-KHTN Điều 17.3.d'),
  condition('study_time_limit', 'study_time_limit', null, 'Finishing within the maximum study time', 'not_checked', 'QĐ 1175/QĐ-KHTN Điều 2.7'),
];

export function coverageToDate({ groups, combinedMinimums }: Pick<DegreeAudit, 'groups' | 'combinedMinimums'>): Pick<TermSummary, 'cumulativeGroups' | 'cumulativeCombinedMinimums'> {
  return {
    cumulativeGroups: groups.map(({ id, passedCredits, inProgressCredits, overflowInCredits, remainingCredits, courses }) => ({
      id,
      passedCredits,
      inProgressCredits,
      overflowInCredits,
      remainingCredits,
      courses: courses.map(({ code, credits, status, grade }) => ({ code, credits, status, grade })),
    })),
    cumulativeCombinedMinimums: combinedMinimums.map(({ id, credits, inProgressCredits, remainingCredits }) => ({ id, credits, inProgressCredits, remainingCredits })),
  };
}

export function degreeAudit(overrides: Partial<DegreeAudit> = {}): DegreeAudit {
  const groups = [
    group(GROUP_C, 'Tự chọn Computer Science (C)', {
      kind: 'elective',
      requiredCredits: null,
      remainingCredits: null,
      inProgressCredits: 4,
      met: true,
      courses: [course('ZZ414', { status: 'in_progress', result: 'in_progress', nameEn: 'Test elective ZZ414' })],
    }),
    group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', {
      passedCredits: 4,
      remainingCredits: 4,
      courses: [course('ZZ201', { status: 'passed', result: 'graded', grade: 8 }), course('ZZ202', { status: 'failed', result: 'graded', grade: 4.5 })],
    }),
    group(GROUP_MATH, 'Kiến thức Math', {
      requiredCredits: 4,
      passedCredits: 4,
      remainingCredits: 0,
      met: true,
      courses: [
        course('ZZ101', { status: 'passed', result: 'exempt' }),
        course('ZZ090', { credits: 1, countsTowardTotal: false, countsTowardGpa: false, status: 'passed', result: 'pass' }),
      ],
    }),
  ];
  const combinedMinimums = [
    {
      id: COMBINED,
      name: 'Kiến thức tự chọn',
      creditsMin: 12,
      officialNotes: 'Ghi chú thử của khối tự chọn.',
      groupIds: [GROUP_C],
      credits: 0,
      inProgressCredits: 4,
      remainingCredits: 8,
      met: false,
    },
  ];
  return {
    programCode: 'APCS',
    trainingType: 'advanced',
    cohortYear: 2024,
    curriculumCode: 'APCS2024',
    asOfTerm: null,
    credits: { accumulated: 9, towardTotal: 8, inProgressTowardTotal: 4, totalRequired: 20, remaining: 12, yearLevel: 1 },
    gpa: { average: 7.75, accumulatedAverage: 8, accumulatedAverageFourPoint: 3.5, classification: 'very_good', gradedCredits: 4 },
    terms: [
      {
        term: { year: 2024, number: 1 },
        kind: 'main',
        credits: 9,
        loadCredits: 5,
        passedCredits: 9,
        average: 7.75,
        accumulatedAverage: 8,
        cumulativeAccumulatedAverage: 8,
        cumulativeAccumulatedAverageChange: null,
        cumulativeAccumulatedCredits: 9,
        cumulativeTowardTotal: 8,
        cumulativeYearLevel: 1,
        cumulativeClassification: 'very_good',
        cumulativeRemaining: 12,
        ...coverageToDate({ groups, combinedMinimums }),
        failedCourseCodes: [],
        inProgressCourseCodes: [],
        caps: { min: 10, max: 22 },
        capViolations: [
          {
            rule: 'below_minimum',
            credits: 5,
            limit: 10,
            citation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
            petition: 'Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).',
          },
        ],
        attempts: [
          { code: 'ZZ090', name: 'Học phần thử ZZ090', credits: 1, result: 'pass', grade: null, passed: true, inProgress: false, requirementGroupId: GROUP_MATH },
          { code: 'ZZ101', name: 'Học phần thử ZZ101', credits: 4, result: 'exempt', grade: null, passed: true, inProgress: false, requirementGroupId: GROUP_MATH },
          { code: 'ZZ201', name: 'Học phần thử ZZ201', credits: 4, result: 'graded', grade: 8, passed: true, inProgress: false, requirementGroupId: GROUP_A },
        ],
      },
    ],
    groups,
    combinedMinimums,
    unmatchedCourses: [{ code: 'ZZ999', name: 'Môn ngoài chương trình thử', credits: 3, result: 'graded', grade: 9, passed: true, inProgress: false }],
    registration: [],
    graduation: {
      status: 'not_yet',
      met: [condition(`group:${GROUP_MATH}`, 'requirement_group', GROUP_MATH, 'Requirement group "Kiến thức Math"', 'met')],
      unmet: [
        condition(`group:${GROUP_A}`, 'requirement_group', GROUP_A, 'Requirement group "Kiến thức Computer Science (A): bắt buộc"', 'not_met'),
        condition(`combined:${COMBINED}`, 'combined_minimum', COMBINED, '"Kiến thức tự chọn": at least 12 credits across its groups', 'not_met'),
        condition('total_credits', 'total_credits', null, 'At least 20 credits toward the cohort total', 'not_met'),
      ],
      notChecked: NOT_CHECKED,
    },
    warnings: [
      {
        code: 'not_in_curriculum',
        courseCode: 'ZZ999',
        message: 'No requirement group of the curriculum lists this course, and no course equivalence is recorded, so it counts toward nothing.',
        transcriptCredits: null,
        curriculumCredits: null,
      },
    ],
    ...overrides,
  };
}

export const inProgressRow = (overrides: Partial<TranscriptRow> = {}): TranscriptRow => ({
  courseCode: 'ZZ414',
  courseName: 'Đường truyền dữ liệu và giao thức mạng nâng cao',
  credits: 4,
  result: 'in_progress',
  grade: null,
  term: { year: 2025, number: 2 },
  ...overrides,
});

export function auditWithCourseInProgress(average: number | null = null, gpa: Partial<GpaSummary> = {}): DegreeAudit {
  const { terms, gpa: savedGpa } = degreeAudit();
  const { courseCode: code, courseName: name, credits, result, grade, term } = inProgressRow();
  const attempt = { code, name, credits, result, grade: grade ?? null, passed: false, inProgress: true, requirementGroupId: null };
  return degreeAudit({ gpa: { ...savedGpa, ...gpa }, terms: [...terms, { ...terms[0]!, term, average, inProgressCourseCodes: [code], attempts: [attempt] }] });
}

export function emptyAudit(): DegreeAudit {
  const base = degreeAudit();
  return {
    ...base,
    credits: { accumulated: 0, towardTotal: 0, inProgressTowardTotal: 0, totalRequired: 20, remaining: 20, yearLevel: 1 },
    gpa: { average: null, accumulatedAverage: null, accumulatedAverageFourPoint: null, classification: null, gradedCredits: 0 },
    terms: [],
    groups: [
      group(GROUP_C, 'Tự chọn Computer Science (C)', { kind: 'elective', requiredCredits: null, remainingCredits: null, met: true, courses: [course('ZZ414')] }),
      group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', { courses: [course('ZZ201'), course('ZZ202')] }),
      group(GROUP_MATH, 'Kiến thức Math', { requiredCredits: 4, remainingCredits: 4, courses: [course('ZZ101')] }),
    ],
    combinedMinimums: [{ ...base.combinedMinimums[0]!, credits: 0, inProgressCredits: 0, remainingCredits: 12 }],
    unmatchedCourses: [],
    registration: [],
    graduation: {
      status: 'not_yet',
      met: [],
      unmet: [
        condition(`group:${GROUP_A}`, 'requirement_group', GROUP_A, 'Requirement group "Kiến thức Computer Science (A): bắt buộc"', 'not_met'),
        condition(`group:${GROUP_MATH}`, 'requirement_group', GROUP_MATH, 'Requirement group "Kiến thức Math"', 'not_met'),
        condition(`combined:${COMBINED}`, 'combined_minimum', COMBINED, '"Kiến thức tự chọn": at least 12 credits across its groups', 'not_met'),
        condition('total_credits', 'total_credits', null, 'At least 20 credits toward the cohort total', 'not_met'),
      ],
      notChecked: NOT_CHECKED,
    },
    warnings: [],
  };
}
