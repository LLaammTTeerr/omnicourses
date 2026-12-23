import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { byText } from '../common/collections.js';
import { isCourseCode } from '../common/course-code.js';
import { Course } from './course.entity.js';
import { courseNotFound, curriculumNotFound } from './curriculum-errors.js';
import type { CourseRules } from './curriculum-rules.js';
import { cohortCurriculum, CurriculumRulesReader } from './curriculum-rules.reader.js';
import { Curriculum } from './curriculum.entity.js';
import { CourseDetailDto, CourseDto, CurriculumCourseDto, CurriculumDto, ProgramDto, ProgramSummaryDto, RequirementGroupDto } from './curriculum.dto.js';
import { Program } from './program.entity.js';
import { RequirementGroup, RequirementGroupCourse } from './requirement-group.entity.js';

export interface CourseSummary {
  nameVi: string;
  nameEn: string | null;
  credits: number;
}

export interface CurriculumLabels {
  code: string;
  cohortYear: number;
  nameVi: string;
  nameEn: string | null;
  program: { code: string; nameVi: string; nameEn: string | null };
  groupNames: Map<string, { name: string; nameEn: string | null }>;
}

@Injectable()
export class CurriculumService {
  constructor(
    @InjectRepository(Program) private readonly programs: Repository<Program>,
    @InjectRepository(Curriculum) private readonly curriculums: Repository<Curriculum>,
    @InjectRepository(Course) private readonly courses: Repository<Course>,
    @InjectRepository(RequirementGroup) private readonly groups: Repository<RequirementGroup>,
    @InjectRepository(RequirementGroupCourse) private readonly links: Repository<RequirementGroupCourse>,
    private readonly rules: CurriculumRulesReader,
  ) {}

  async listPrograms(): Promise<ProgramDto[]> {
    const rows = await this.programs.find({ relations: { curriculums: true } });
    return rows
      .map((p) => ({ ...programSummary(p), cohortYears: yearsOf(p.curriculums), offeredCohortYears: yearsOf(p.curriculums.filter((c) => c.offered)) }))
      .sort((a, b) => byText(a.code, b.code));
  }

  async findCurriculum(programCode: string, cohortYear: number): Promise<CurriculumDto | null> {
    const where = cohortCurriculum(programCode, cohortYear);
    if (!where) return null;
    const row = await this.curriculums.findOne({ where, relations: { program: true, requirementGroups: { courseLinks: { course: true } } } });
    if (!row) return null;
    const [rules, options] = await Promise.all([this.rules.courseRules(row.id), this.rules.groupOptions(row.requirementGroups)]);
    return curriculumDto(row, { ...rules, options });
  }

  async getCurriculum(programCode: string, cohortYear: number): Promise<CurriculumDto> {
    const curriculum = await this.findCurriculum(programCode, cohortYear);
    if (!curriculum) throw curriculumNotFound();
    return curriculum;
  }

  async findCourse(code: string): Promise<CourseDetailDto | null> {
    if (!isCourseCode(code)) return null;
    const course = await this.courses.findOneBy({ code });
    if (!course) return null;
    const links = await this.links.find({
      where: { courseCode: code },
      relations: { requirementGroup: { curriculum: { program: true } } },
    });
    const memberships = links
      .map(({ requirementGroup: g }) => ({
        programCode: g.curriculum.program.code,
        cohortYear: g.curriculum.cohortYear,
        curriculumCode: g.curriculum.code,
        requirementGroupId: g.id,
        requirementGroupName: g.name,
        requirementGroupNameEn: g.nameEn,
        kind: g.kind,
      }))
      .sort((a, b) => byText(a.programCode, b.programCode) || a.cohortYear - b.cohortYear || byText(a.requirementGroupName, b.requirementGroupName));
    return { ...courseDto(course), memberships };
  }

  async getCourse(code: string): Promise<CourseDetailDto> {
    const course = await this.findCourse(code);
    if (!course) throw courseNotFound();
    return course;
  }

  async findCurriculumId(programCode: string, cohortYear: number): Promise<string | null> {
    const where = cohortCurriculum(programCode, cohortYear);
    if (!where) return null;
    const row = await this.curriculums.findOne({ select: { id: true }, where });
    return row?.id ?? null;
  }

  async catalogCourses(codes: readonly string[], manager?: EntityManager): Promise<Map<string, CourseSummary>> {
    const wellFormed = [...new Set(codes)].filter(isCourseCode);
    if (!wellFormed.length) return new Map();
    const select = { code: true, nameVi: true, nameEn: true, credits: true };
    const rows = manager
      ? await manager.getRepository(Course).find({ select, where: { code: In(wellFormed) }, lock: { mode: 'for_key_share' } })
      : await this.courses.find({ select, where: { code: In(wellFormed) } });
    return new Map(rows.map((c) => [c.code, { nameVi: c.nameVi, nameEn: c.nameEn, credits: c.credits }]));
  }

  async curriculumLabels(curriculumId: string): Promise<CurriculumLabels | null> {
    const row = await this.curriculums.findOne({ where: { id: curriculumId }, relations: { program: true, requirementGroups: true } });
    if (!row) return null;
    return {
      code: row.code,
      cohortYear: row.cohortYear,
      nameVi: row.nameVi,
      nameEn: row.nameEn,
      program: { code: row.program.code, nameVi: row.program.nameVi, nameEn: row.program.nameEn },
      groupNames: new Map(row.requirementGroups.map((g) => [g.id, { name: g.name, nameEn: g.nameEn }])),
    };
  }

  async requirementGroupIds(curriculumId: string, manager?: EntityManager): Promise<Set<string>> {
    const select = { id: true };
    const where = { curriculumId };
    const rows = manager
      ? await manager.getRepository(RequirementGroup).find({ select, where, lock: { mode: 'for_key_share' } })
      : await this.groups.find({ select, where });
    return new Set(rows.map((g) => g.id));
  }
}

function programSummary(program: Program): ProgramSummaryDto {
  return { code: program.code, nameVi: program.nameVi, nameEn: program.nameEn, faculty: program.faculty, trainingType: program.trainingType };
}

export function courseDto(course: Course): CourseDto {
  return {
    code: course.code,
    nameVi: course.nameVi,
    nameEn: course.nameEn,
    credits: course.credits,
    theoryPeriods: course.theoryPeriods,
    labPeriods: course.labPeriods,
    exercisePeriods: course.exercisePeriods,
    projectPeriods: course.projectPeriods,
  };
}

function curriculumCourseDto(course: Course, rules: CourseRules): CurriculumCourseDto {
  return {
    ...courseDto(course),
    prerequisites: rules.prerequisites.get(course.code) ?? null,
    offeringTerms: rules.offeringTerms.get(course.code) ?? null,
    registrationRule: rules.registrationRules.get(course.code) ?? null,
  };
}

interface ReadRules extends CourseRules {
  options: ReadonlyMap<string, string[][]>;
}

function groupDto(group: RequirementGroup, rules: ReadRules): RequirementGroupDto {
  return {
    id: group.id,
    name: group.name,
    nameEn: group.nameEn,
    kind: group.kind,
    creditsTotal: group.creditsTotal,
    creditsTotalMin: group.creditsTotalMin,
    officialNotes: group.officialNotes,
    officialNotesEn: group.officialNotesEn,
    options: rules.options.get(group.id) ?? [],
    courses: group.courseLinks.map((link) => curriculumCourseDto(link.course, rules)).sort((a, b) => byText(a.code, b.code)),
  };
}

function curriculumDto(curriculum: Curriculum, rules: ReadRules): CurriculumDto {
  return {
    id: curriculum.id,
    code: curriculum.code,
    program: programSummary(curriculum.program),
    cohortYear: curriculum.cohortYear,
    nameVi: curriculum.nameVi,
    nameEn: curriculum.nameEn,
    language: curriculum.language,
    totalCreditsMin: curriculum.totalCreditsMin,
    requirementGroups: curriculum.requirementGroups.map((g) => groupDto(g, rules)).sort((a, b) => byText(a.name, b.name)),
  };
}

const yearsOf = (curriculums: readonly Curriculum[]): number[] => curriculums.map((c) => c.cohortYear).sort((a, b) => a - b);
