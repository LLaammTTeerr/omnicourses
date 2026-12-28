import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, In, Repository } from 'typeorm';
import { byText, groupBy } from '../common/collections.js';
import { asTermNumber, toTerm } from '../terms/term.js';
import { CombinedMinimum } from './combined-minimum.entity.js';
import { CourseOfferingTerm, CoursePrerequisiteList, CourseRegistrationRule } from './course-rules.entities.js';
import { Curriculum } from './curriculum.entity.js';
import type {
  CourseRegistrationRule as RegistrationRule,
  CourseRules,
  CurriculumRuleCombinedMinimum,
  CurriculumRuleCourse,
  CurriculumRuleGroup,
  CurriculumRules,
} from './curriculum-rules.js';
import { type RequirementGroup, type RequirementGroupCourse, RequirementGroupOptionCourse, RequirementGroupOverflow } from './requirement-group.entity.js';

const byNameThenId = (a: { name: string; id: string }, b: { name: string; id: string }): number => byText(a.name, b.name) || byText(a.id, b.id);

export function cohortCurriculum(programCode: string, cohortYear: number): FindOptionsWhere<Curriculum> | null {
  if (!Number.isInteger(cohortYear)) return null;
  return { cohortYear, program: { code: programCode } };
}

@Injectable()
export class CurriculumRulesReader {
  constructor(
    @InjectRepository(Curriculum) private readonly curriculums: Repository<Curriculum>,
    @InjectRepository(CombinedMinimum) private readonly minimums: Repository<CombinedMinimum>,
    @InjectRepository(RequirementGroupOverflow) private readonly overflows: Repository<RequirementGroupOverflow>,
    @InjectRepository(CoursePrerequisiteList) private readonly lists: Repository<CoursePrerequisiteList>,
    @InjectRepository(CourseOfferingTerm) private readonly offerings: Repository<CourseOfferingTerm>,
    @InjectRepository(CourseRegistrationRule) private readonly registrations: Repository<CourseRegistrationRule>,
    @InjectRepository(RequirementGroupOptionCourse) private readonly optionCourses: Repository<RequirementGroupOptionCourse>,
  ) {}

  async rulesFor(curriculumId: string): Promise<CurriculumRules | null> {
    const row = await this.curriculums.findOne({
      where: { id: curriculumId },
      relations: { program: true, requirementGroups: { courseLinks: { course: true } } },
    });
    if (!row) return null;
    const [minimums, overflowTo, options, courseRules] = await Promise.all([
      this.minimums.find({ where: { curriculumId: row.id }, relations: { groupLinks: true } }),
      this.overflowTargets(row.requirementGroups),
      this.groupOptions(row.requirementGroups),
      this.courseRules(row.id),
    ]);
    return {
      programCode: row.program.code,
      trainingType: row.program.trainingType,
      cohortYear: row.cohortYear,
      curriculumCode: row.code,
      totalCreditsMin: row.totalCreditsMin,
      groups: row.requirementGroups.map((g) => toRuleGroup(g, overflowTo, options)).sort(byNameThenId),
      combinedMinimums: minimums.map(toRuleCombinedMinimum).sort(byNameThenId),
      ...courseRules,
    };
  }

  async courseRules(curriculumId: string): Promise<CourseRules> {
    const [lists, offerings, registrations] = await Promise.all([
      this.lists.find({ where: { curriculumId }, relations: { prerequisites: true } }),
      this.offerings.find({ where: { curriculumId } }),
      this.registrations.find({ where: { curriculumId } }),
    ]);
    const prerequisites = new Map(lists.map((l) => [l.courseCode, l.prerequisites.map((p) => p.prerequisiteCode).sort(byText)]));
    const offeringTerms = new Map(
      [...groupBy(offerings, (o) => o.courseCode)].map(([code, rows]) => [code, rows.map((o) => asTermNumber(o.termNumber)).sort((a, b) => a - b)]),
    );
    const registrationRules = new Map(registrations.map((r) => [r.courseCode, toRegistrationRule(r)]));
    return { prerequisites, offeringTerms, registrationRules };
  }

  private async overflowTargets(groups: readonly RequirementGroup[]): Promise<Map<string, string>> {
    if (!groups.length) return new Map();
    const overflows = await this.overflows.find({ where: { fromGroupId: In(groups.map((g) => g.id)) } });
    return new Map(overflows.map((o) => [o.fromGroupId, o.toGroupId]));
  }

  async groupOptions(groups: readonly RequirementGroup[]): Promise<Map<string, string[][]>> {
    if (!groups.length) return new Map();
    const rows = await this.optionCourses.find({ where: { requirementGroupId: In(groups.map((g) => g.id)) } });
    return new Map([...groupBy(rows, (r) => r.requirementGroupId)].map(([groupId, courses]) => [groupId, optionsOf(courses)]));
  }
}

export function optionsOf(courses: readonly RequirementGroupOptionCourse[]): string[][] {
  return [...groupBy(courses, (c) => c.optionNumber)]
    .sort(([a], [b]) => a - b)
    .map(([, option]) => option.map((c) => c.courseCode).sort(byText));
}

export function toRegistrationRule(row: CourseRegistrationRule): RegistrationRule {
  return {
    earliest: row.earliestYearOfStudy === null || row.earliestTermNumber === null ? null : { yearOfStudy: row.earliestYearOfStudy, number: asTermNumber(row.earliestTermNumber) },
    creditMinimum:
      row.accumulatedCreditsMin === null || row.creditsMinFromYear === null || row.creditsMinFromTermNumber === null
        ? null
        : { credits: row.accumulatedCreditsMin, from: toTerm(row.creditsMinFromYear, row.creditsMinFromTermNumber) },
    isInternship: row.isInternship,
    directlyAfter: row.directlyAfterCourseCode,
  };
}

function toRuleCourse(link: RequirementGroupCourse): CurriculumRuleCourse {
  return {
    code: link.course.code,
    nameVi: link.course.nameVi,
    nameEn: link.course.nameEn,
    credits: link.course.credits,
    countsTowardTotal: link.countsTowardTotal,
    countsTowardGpa: link.countsTowardGpa,
  };
}

function toRuleGroup(group: RequirementGroup, overflowTo: ReadonlyMap<string, string>, options: ReadonlyMap<string, string[][]>): CurriculumRuleGroup {
  return {
    id: group.id,
    name: group.name,
    nameEn: group.nameEn,
    kind: group.kind,
    creditsTotal: group.creditsTotal,
    creditsTotalMin: group.creditsTotalMin,
    overflowToGroupId: overflowTo.get(group.id) ?? null,
    options: options.get(group.id) ?? [],
    courses: group.courseLinks.map(toRuleCourse).sort((a, b) => byText(a.code, b.code)),
  };
}

function toRuleCombinedMinimum(minimum: CombinedMinimum): CurriculumRuleCombinedMinimum {
  return {
    id: minimum.id,
    name: minimum.name,
    creditsMin: minimum.creditsMin,
    officialNotes: minimum.officialNotes,
    groupIds: minimum.groupLinks.map((l) => l.requirementGroupId).sort(byText),
  };
}
