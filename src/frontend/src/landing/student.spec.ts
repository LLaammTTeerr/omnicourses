import { describe, expect, it } from 'vitest';
import { apcs2025 } from '../../../backend/src/curriculum/seeds/apcs-2025.js';
import { apcsNoPrerequisites } from '../../../backend/src/curriculum/seeds/apcs-prerequisites.js';
import { CITATIONS } from '../../../backend/src/rules/types.js';
import { groupColour } from '../curriculum/present.js';
import { AVERAGES, COURSES, creditsAt, EARNED, GRADES, groupSpec, IN_PROGRESS, LANDING_GROUPS, NOW, progressNow, RULE_COURSE, RULE_ISSUE, RULE_NEEDS, TERMS, TOTAL, type LandingGroup } from './student.js';

const MAIN_TERM_CAP = 22;
const SEEDED_GROUPS: Record<LandingGroup, readonly string[]> = {
  core: ['Computer Science (A): compulsory'],
  elec: ['Computer Science (A): elective'],
  gen: ['Non-Computer Science'],
  math: ['Mathematics'],
  phys: ['Physics'],
  elective: ['Elective Mathematics (B)', 'Elective Computer Science (C)'],
  thesis: ['Graduation'],
};
const creditsOf = (courses: readonly { credits: number }[]) => courses.reduce((sum, course) => sum + course.credits, 0);

describe('the example student on the landing page', () => {
  it('takes only courses of the APCS 2025 curriculum, with their real names, credits and group', () => {
    const rows = apcs2025.groups.flatMap((group) => group.rows.map((row) => ({ ...row, group: group.name_en })));
    const english = new Map(apcs2025.appendix.map((entry) => [entry.code, entry.name_en]));

    for (const course of COURSES) {
      const row = rows.find((candidate) => candidate.code === course.code);
      expect({ code: row?.code, credits: row?.credits, name: { vi: row?.name_vi, en: english.get(course.code) } }).toEqual({ code: course.code, credits: course.credits, name: course.name });
      expect(SEEDED_GROUPS[course.group]).toContain(row?.group);
    }
  });

  it('needs the credits that the curriculum prints', () => {
    expect(TOTAL).toBe(apcs2025.curriculum.total_credits_min);
    for (const [id, names] of Object.entries(SEEDED_GROUPS)) {
      const printed = apcs2025.groups.filter((group) => names.includes(group.name_en!)).map((group) => group.credits_total ?? group.credits_total_min);
      if (id !== 'elective') expect(printed).toEqual([groupSpec(id as LandingGroup).required]);
    }
    expect(groupSpec('elective').required).toBe(apcs2025.blocks.find((block) => block.at_least)?.credits);
  });

  it('gives each group the colour that the app gives it', () => {
    for (const { id, colour } of LANDING_GROUPS) {
      const seeded = apcs2025.groups.filter((group) => SEEDED_GROUPS[id].includes(group.name_en!));
      expect(seeded.map(groupColour)).toContain(colour);
    }
  });

  it('ends with every group complete, each course once and no term above the cap', () => {
    for (const group of LANDING_GROUPS) expect(creditsOf(COURSES.filter((course) => course.group === group.id))).toBeGreaterThanOrEqual(group.required);
    expect(new Set(COURSES.map((course) => course.code)).size).toBe(COURSES.length);
    for (const index of TERMS.keys()) expect(creditsOf(COURSES.filter((course) => course.term === index))).toBeLessThanOrEqual(MAIN_TERM_CAP);
    expect(creditsAt(TERMS.length)).toBe(TOTAL);
  });

  it('counts passed and current credits apart', () => {
    expect({ EARNED, IN_PROGRESS }).toEqual({ EARNED: 50, IN_PROGRESS: 18 });
  });

  it('shows averages that its grades add up to', () => {
    const mean = (courses: typeof COURSES) => Number((courses.reduce((sum, { code, credits }) => sum + GRADES[code]! * credits, 0) / creditsOf(courses)).toFixed(2));
    expect(AVERAGES).toEqual(Array.from({ length: NOW }, (_, index) => ({ term: mean(COURSES.filter(({ term }) => term === index)), cumulative: mean(COURSES.filter(({ term }) => term <= index)) })));
  });

  it('fills each group from the courses the opened group lists', () => {
    for (const { d, c, left, done, cur, todo, row } of progressNow('vi')) {
      expect({ d, c }).toEqual({ d: creditsOf(done), c: creditsOf(cur) });
      expect(d + c + left!).toBe(row.required);
      expect(creditsOf(todo)).toBeGreaterThanOrEqual(left!);
    }
  });

  it('shows the one prerequisite that the curriculum prints', () => {
    expect(apcsNoPrerequisites.except.map(({ code, requires }) => ({ code, requires }))).toEqual([{ code: RULE_COURSE, requires: [RULE_NEEDS] }]);
  });

  it('cites the clause that the rule engine cites for a missing prerequisite', () => {
    expect(RULE_ISSUE.citation).toBe(CITATIONS.prerequisite);
  });
});
