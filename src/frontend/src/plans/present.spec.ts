import { describe, expect, it } from 'vitest';
import { commonestCredits, courseMap } from './present.js';
import { CURRICULUM, curriculumCourse, ELECTIVE_GROUP, group } from './testing/fixtures.js';

describe('commonestCredits', () => {
  it('offers the credits most courses of the group carry', () => {
    const g = group(ELECTIVE_GROUP, 'Tự chọn', 'elective', [curriculumCourse('ZZ401', 'A', 4), curriculumCourse('ZZ402', 'B', 3), curriculumCourse('ZZ403', 'C', 3)]);
    expect(commonestCredits(g)).toBe(3);
  });

  it('takes the larger credits on a tie', () => {
    const g = group(ELECTIVE_GROUP, 'Tự chọn', 'elective', [curriculumCourse('ZZ401', 'A', 2), curriculumCourse('ZZ402', 'B', 4)]);
    expect(commonestCredits(g)).toBe(4);
  });
});

describe('courseMap', () => {
  it('uses the preferred occurrence of a course when it is listed under two groups', () => {
    const core = CURRICULUM.requirementGroups[0]!;
    const elective = group(ELECTIVE_GROUP, 'Tự chọn Computer Science (C)', 'elective', [{ ...core.courses[0]!, credits: 8 }]);
    const catalog = courseMap([elective, core]);
    expect(catalog.get('ZZ101')).toMatchObject({ course: core.courses[0], colour: 'core' });
    expect(catalog.get('ZZ102')?.course).toBe(core.courses[1]);
  });
});
