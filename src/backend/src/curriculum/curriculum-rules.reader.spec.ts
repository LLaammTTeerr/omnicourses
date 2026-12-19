import type { Repository } from 'typeorm';
import { describe, expect, it } from 'vitest';
import type { CombinedMinimum } from './combined-minimum.entity.js';
import type { CourseOfferingTerm, CoursePrerequisiteList, CourseRegistrationRule } from './course-rules.entities.js';
import { CurriculumRulesReader } from './curriculum-rules.reader.js';
import type { Curriculum } from './curriculum.entity.js';
import type { RequirementGroup, RequirementGroupOptionCourse, RequirementGroupOverflow } from './requirement-group.entity.js';

const CURRICULUM_ID = 'c1';
const GRADUATION = 'g-graduation';
const OTHER = 'g-other';

const groupRow = (id: string, name: string, codes: string[]) =>
  ({
    id,
    name,
    kind: 'elective',
    creditsTotal: null,
    creditsTotalMin: 10,
    courseLinks: codes.map((code) => ({ countsTowardTotal: true, countsTowardGpa: true, course: { code, nameVi: code, nameEn: null, credits: 5 } })),
  }) as unknown as RequirementGroup;

const curriculumRow = {
  id: CURRICULUM_ID,
  code: 'ZZ2030',
  cohortYear: 2030,
  totalCreditsMin: 120,
  program: { code: 'ZZ', trainingType: 'advanced' },
  requirementGroups: [groupRow(GRADUATION, 'Tốt nghiệp', ['ZZT1', 'ZZT2', 'ZZT3']), groupRow(OTHER, 'Khác', ['ZZA1'])],
} as unknown as Curriculum;

const optionRow = (optionNumber: number, courseCode: string) => ({ requirementGroupId: GRADUATION, optionNumber, courseCode }) as RequirementGroupOptionCourse;

const ruleRow = (courseCode: string, fields: Partial<CourseRegistrationRule>) =>
  ({
    curriculumId: CURRICULUM_ID,
    courseCode,
    earliestYearOfStudy: null,
    earliestTermNumber: null,
    accumulatedCreditsMin: null,
    creditsMinFromYear: null,
    creditsMinFromTermNumber: null,
    isInternship: false,
    directlyAfterCourseCode: null,
    ...fields,
  }) as CourseRegistrationRule;

const minimumRow = (groupIds: string[]) =>
  ({ id: 'm-elective', name: 'Kiến thức tự chọn', creditsMin: 43, officialNotes: null, groupLinks: groupIds.map((requirementGroupId) => ({ requirementGroupId })) }) as unknown as CombinedMinimum;

const listRow = (courseCode: string, prerequisiteCodes: string[]) =>
  ({ curriculumId: CURRICULUM_ID, courseCode, prerequisites: prerequisiteCodes.map((prerequisiteCode) => ({ prerequisiteCode })) }) as unknown as CoursePrerequisiteList;

const offeringRow = (courseCode: string, termNumber: number) => ({ curriculumId: CURRICULUM_ID, courseCode, termNumber }) as CourseOfferingTerm;

const repository = <T>(rows: T[], one: T | null = null) => ({ find: async () => rows, findOne: async () => one }) as unknown as Repository<T & object>;

interface StoredRows {
  curriculum?: Curriculum;
  minimums?: CombinedMinimum[];
  lists?: CoursePrerequisiteList[];
  offerings?: CourseOfferingTerm[];
  rules?: CourseRegistrationRule[];
  options?: RequirementGroupOptionCourse[];
}

function reader({ curriculum = curriculumRow, minimums = [], lists = [], offerings = [], rules = [], options = [] }: StoredRows): CurriculumRulesReader {
  return new CurriculumRulesReader(
    repository<Curriculum>([], curriculum),
    repository(minimums),
    repository<RequirementGroupOverflow>([]),
    repository(lists),
    repository(offerings),
    repository(rules),
    repository(options),
  );
}

describe('CurriculumRulesReader: graduation options and registration rules (#449)', () => {
  it('reads the options of a group in option order, each option sorted by course code', async () => {
    const rules = await reader({ options: [optionRow(2, 'ZZT3'), optionRow(1, 'ZZT1'), optionRow(2, 'ZZT2')] }).rulesFor(CURRICULUM_ID);
    expect(rules!.groups.map((g) => [g.id, g.options])).toEqual([
      [OTHER, []],
      [GRADUATION, [['ZZT1'], ['ZZT2', 'ZZT3']]],
    ]);
  });

  it('gives a course with no rule row no entry: no row means no rule, not an unknown one', async () => {
    const { registrationRules } = await reader({ rules: [ruleRow('ZZT1', { earliestYearOfStudy: 4, earliestTermNumber: 1 })] }).courseRules(CURRICULUM_ID);
    expect([...registrationRules.keys()]).toEqual(['ZZT1']);
  });

  it('maps the earliest term to a term of study, the credit minimum to its credits and first term, and the course it directly follows', async () => {
    const { registrationRules } = await reader({
      rules: [
        ruleRow('ZZI1', { earliestYearOfStudy: 3, earliestTermNumber: 3, isInternship: true }),
        ruleRow('ZZT1', { earliestYearOfStudy: 4, earliestTermNumber: 1, accumulatedCreditsMin: 140, creditsMinFromYear: 2026, creditsMinFromTermNumber: 1 }),
        ruleRow('ZZT9', { accumulatedCreditsMin: 110, creditsMinFromYear: 2026, creditsMinFromTermNumber: 2, directlyAfterCourseCode: 'ZZT8' }),
      ],
    }).courseRules(CURRICULUM_ID);
    expect(Object.fromEntries(registrationRules)).toEqual({
      ZZI1: { earliest: { yearOfStudy: 3, number: 3 }, creditMinimum: null, isInternship: true, directlyAfter: null },
      ZZT1: { earliest: { yearOfStudy: 4, number: 1 }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null },
      ZZT9: { earliest: null, creditMinimum: { credits: 110, from: { year: 2026, number: 2 } }, isInternship: false, directlyAfter: 'ZZT8' },
    });
  });
});

describe('CurriculumRulesReader: the order it hands the rule engine, whatever the order of the stored rows', () => {
  it("lists a group's courses by code", async () => {
    const curriculum = { ...curriculumRow, requirementGroups: [groupRow(GRADUATION, 'Tốt nghiệp', ['ZZT3', 'ZZT1', 'ZZT2'])] } as Curriculum;
    const rules = await reader({ curriculum }).rulesFor(CURRICULUM_ID);
    expect(rules!.groups.map((g) => g.courses.map((c) => c.code))).toEqual([['ZZT1', 'ZZT2', 'ZZT3']]);
  });

  it('lists the groups of a combined minimum by id', async () => {
    const rules = await reader({ minimums: [minimumRow([OTHER, GRADUATION])] }).rulesFor(CURRICULUM_ID);
    expect(rules!.combinedMinimums.map((m) => m.groupIds)).toEqual([[GRADUATION, OTHER]]);
  });

  it("lists a course's prerequisites by code", async () => {
    const { prerequisites } = await reader({ lists: [listRow('ZZT3', ['ZZT2', 'ZZT1'])] }).courseRules(CURRICULUM_ID);
    expect(Object.fromEntries(prerequisites)).toEqual({ ZZT3: ['ZZT1', 'ZZT2'] });
  });

  it("lists a course's offering terms in term order", async () => {
    const { offeringTerms } = await reader({ offerings: [offeringRow('ZZT3', 3), offeringRow('ZZT3', 1)] }).courseRules(CURRICULUM_ID);
    expect(Object.fromEntries(offeringTerms)).toEqual({ ZZT3: [1, 3] });
  });
});
