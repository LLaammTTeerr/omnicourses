import { byText } from '../common/collections.js';
import type { CurriculumRuleCourse, CurriculumRuleGroup, CurriculumRules } from '../curriculum/curriculum-rules.js';
import { courseStatus, type CourseRecord } from './attempts.js';
import type { CombinedMinimumCoverage, CourseCoverage, GroupCoverage, GroupOptionCoverage, TranscriptCourseStatus } from './types.js';

export interface CountedLink {
  group: CurriculumRuleGroup;
  course: CurriculumRuleCourse;
}

export function placements(rules: CurriculumRules): Map<string, CountedLink> {
  const order = [...rules.groups].sort(
    (a, b) => Number(a.kind !== 'compulsory') - Number(b.kind !== 'compulsory') || byText(a.name, b.name) || byText(a.id, b.id),
  );
  const result = new Map<string, CountedLink>();
  for (const group of order) {
    for (const course of group.courses) if (!result.has(course.code)) result.set(course.code, { group, course });
  }
  return result;
}

export function creditsOf(course: CurriculumRuleCourse, transcriptCredits: number | null): number {
  return transcriptCredits === null ? course.credits : Math.min(course.credits, transcriptCredits);
}

export function recordCredits(record: CourseRecord): number {
  return (record.official ?? record.attempts.at(-1)!).credits;
}

const takenOrTaking = (record: CourseRecord | undefined): boolean => record !== undefined && (record.passed || record.inProgress);
const passedRecord = (record: CourseRecord | undefined): boolean => record?.passed === true;

export type OptionCredit = 'earned' | 'pending' | 'withheld';

export function optionCredits(rules: CurriculumRules, records: ReadonlyMap<string, CourseRecord>): Map<string, OptionCredit> {
  const options = rules.groups.flatMap((g) => g.options);
  const whole = (option: readonly string[], test: (record: CourseRecord | undefined) => boolean) => option.every((code) => test(records.get(code)));
  return new Map(
    [...new Set(options.flat())].map((code): [string, OptionCredit] => {
      const own = options.filter((option) => option.includes(code));
      if (own.some((option) => whole(option, passedRecord))) return [code, 'earned'];
      return [code, own.some((option) => whole(option, takenOrTaking)) ? 'pending' : 'withheld'];
    }),
  );
}

export type CountedStatus = 'passed' | 'in_progress' | null;

export function countedStatus(record: CourseRecord, credit: OptionCredit | undefined): CountedStatus {
  if (credit === 'withheld') return null;
  if (record.passed) return credit === 'pending' ? 'in_progress' : 'passed';
  return record.inProgress ? 'in_progress' : null;
}

export const creditEarned = (credit: OptionCredit | undefined): boolean => credit === undefined || credit === 'earned';

export const gradeWithheld = (record: CourseRecord, credit: OptionCredit | undefined): boolean => record.passed && !creditEarned(credit);

function optionCoverage(options: readonly string[][], records: ReadonlyMap<string, CourseRecord>): GroupOptionCoverage[] {
  return options.map((codes) => ({
    courseCodes: [...codes],
    passed: codes.every((code) => passedRecord(records.get(code))),
    started: codes.some((code) => takenOrTaking(records.get(code))),
  }));
}

interface Tally {
  group: CurriculumRuleGroup;
  required: number | null;
  passed: number;
  inProgress: number;
  courses: CourseCoverage[];
}

function tally(group: CurriculumRuleGroup, records: ReadonlyMap<string, CourseRecord>, placed: ReadonlyMap<string, CountedLink>, credits: ReadonlyMap<string, OptionCredit>): Tally {
  const required = group.kind === 'compulsory' ? group.creditsTotal : group.creditsTotalMin;
  let passed = 0;
  let inProgress = 0;
  const courses = group.courses.map((course): CourseCoverage => {
    const record = records.get(course.code);
    const own: TranscriptCourseStatus | 'not_taken' = record ? courseStatus(record) : 'not_taken';
    const countedIn = placed.get(course.code)!.group.id;
    const here = countedIn === group.id;
    const counted = record ? countedStatus(record, credits.get(course.code)) : null;
    if (here && course.countsTowardTotal && record && counted) {
      const courseCredits = creditsOf(course, recordCredits(record));
      if (counted === 'passed') passed += courseCredits;
      else inProgress += courseCredits;
    }
    return {
      code: course.code,
      nameVi: course.nameVi,
      nameEn: course.nameEn,
      credits: course.credits,
      countsTowardTotal: course.countsTowardTotal,
      countsTowardGpa: course.countsTowardGpa,
      status: !here && own === 'passed' ? 'counted_in_other_group' : own,
      result: record?.official?.result ?? null,
      grade: record?.official?.grade ?? null,
      countedInGroupId: !here && (own === 'passed' || own === 'in_progress') ? countedIn : null,
    };
  });
  return { group, required, passed, inProgress, courses };
}

function overflows(tallies: readonly Tally[]): { overflowIn: Map<string, number>; overflowOut: Map<string, number> } {
  const ids = new Set(tallies.map((tally) => tally.group.id));
  const overflowIn = new Map<string, number>();
  const overflowOut = new Map<string, number>();
  for (const t of tallies) {
    const target = t.group.overflowToGroupId;
    if (target === null || !ids.has(target) || target === t.group.id || t.required === null) continue;
    const excess = Math.max(0, t.passed - t.required);
    overflowOut.set(t.group.id, excess);
    overflowIn.set(target, (overflowIn.get(target) ?? 0) + excess);
  }
  return { overflowIn, overflowOut };
}

export function groupCoverage(
  rules: CurriculumRules,
  records: ReadonlyMap<string, CourseRecord>,
  placed: ReadonlyMap<string, CountedLink>,
  credits: ReadonlyMap<string, OptionCredit> = optionCredits(rules, records),
): GroupCoverage[] {
  const tallies = rules.groups.map((g) => tally(g, records, placed, credits));
  const { overflowIn, overflowOut } = overflows(tallies);
  return tallies.map((t) => {
    const into = overflowIn.get(t.group.id) ?? 0;
    const options = optionCoverage(t.group.options, records);
    const optionMet = options.length === 0 || options.some((o) => o.passed);
    const met =
      t.group.kind === 'compulsory'
        ? t.group.courses.every((c) => records.get(c.code)?.passed === true)
        : optionMet && (t.required === null || t.passed + into >= t.required);
    return {
      id: t.group.id,
      name: t.group.name,
      nameEn: t.group.nameEn,
      kind: t.group.kind,
      requiredCredits: t.required,
      passedCredits: t.passed,
      inProgressCredits: t.inProgress,
      overflowInCredits: into,
      overflowOutCredits: overflowOut.get(t.group.id) ?? 0,
      overflowToGroupId: t.group.overflowToGroupId,
      remainingCredits: t.required === null ? null : met ? 0 : Math.max(0, t.required - t.passed - into - t.inProgress),
      met,
      options,
      courses: t.courses,
    };
  });
}

export function stillNeeded({ kind, met, courses, options }: GroupCoverage): { courses: CourseCoverage[]; options: CourseCoverage[][] } {
  const unfinished = met ? [] : courses.filter((c) => c.status !== 'passed' && c.status !== 'counted_in_other_group');
  const byCode = new Map(unfinished.map((c) => [c.code, c]));
  return {
    courses: kind === 'compulsory' ? unfinished : [],
    options: met || options.some((o) => o.passed) ? [] : options.map((o) => o.courseCodes.flatMap((code) => byCode.get(code) ?? [])),
  };
}

export function combinedMinimumCoverage(rules: CurriculumRules, groups: readonly GroupCoverage[]): CombinedMinimumCoverage[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  return rules.combinedMinimums.map((minimum) => {
    const members = new Set(minimum.groupIds.filter((id) => byId.has(id)));
    let credits = 0;
    let inProgress = 0;
    for (const id of members) {
      const group = byId.get(id)!;
      credits += group.passedCredits;
      if (group.overflowToGroupId !== null && !members.has(group.overflowToGroupId)) credits -= group.overflowOutCredits;
      inProgress += group.inProgressCredits;
    }
    for (const g of groups) {
      if (!members.has(g.id) && g.overflowToGroupId !== null && members.has(g.overflowToGroupId)) credits += g.overflowOutCredits;
    }
    return {
      id: minimum.id,
      name: minimum.name,
      creditsMin: minimum.creditsMin,
      officialNotes: minimum.officialNotes,
      groupIds: [...minimum.groupIds],
      credits,
      inProgressCredits: inProgress,
      remainingCredits: Math.max(0, minimum.creditsMin - credits - inProgress),
      met: credits >= minimum.creditsMin,
    };
  });
}
