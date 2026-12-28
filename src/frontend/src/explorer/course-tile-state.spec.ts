import { describe, expect, it } from 'vitest';
import type { CourseStanding, CurriculumCourse } from '../curriculum/api.js';
import { prerequisiteNote, stateOfStanding } from './course-tile-state.js';

const standing = (extra: Partial<CourseStanding>): CourseStanding => ({ code: 'ZZ101', transcriptStatus: null, readiness: null, missingPrerequisites: [], ...extra });
const courseAfter = (prerequisites: string[] | null) => ({ prerequisites }) as CurriculumCourse;

describe('stateOfStanding (F4 course tile)', () => {
  it.each([
    [{ transcriptStatus: 'passed' }, { kind: 'passed' }],
    [{ transcriptStatus: 'in_progress', readiness: 'locked', missingPrerequisites: ['ZZ100'] }, { kind: 'inProgress' }],
    [{ transcriptStatus: 'failed', readiness: 'available' }, { kind: 'failed' }],
    [{ readiness: 'available' }, { kind: 'notTaken' }],
    [{}, { kind: 'notTaken' }],
    [{ readiness: 'locked', missingPrerequisites: ['ZZ100'] }, { kind: 'locked', courseCode: 'ZZ100', others: 0 }],
    [{ readiness: 'locked', missingPrerequisites: ['ZZ100', 'ZZ099', 'ZZ098'] }, { kind: 'locked', courseCode: 'ZZ100', others: 2 }],
  ] as const)('draws %j as %j', (given, expected) => {
    expect(stateOfStanding(standing(given as Partial<CourseStanding>))).toEqual(expected);
  });

  it('says nothing about a course the API sent no standing for', () => {
    expect(stateOfStanding(null)).toBeNull();
  });
});

describe('prerequisiteNote', () => {
  it('says prerequisites are met only for a course that has some', () => {
    expect(prerequisiteNote(courseAfter(['ZZ100']), standing({ readiness: 'available' }))).toEqual({ met: true });
    expect(prerequisiteNote(courseAfter([]), standing({ readiness: 'available' }))).toBeNull();
  });

  it('names a missing prerequisite beside a result, and leaves it to the state when there is no result', () => {
    const locked = { readiness: 'locked', missingPrerequisites: ['ZZ100'] } as const;
    const course = courseAfter(['ZZ100']);
    expect(prerequisiteNote(course, standing({ ...locked, transcriptStatus: 'failed', missingPrerequisites: ['ZZ100'] }))).toEqual({ met: false, missing: { kind: 'locked', courseCode: 'ZZ100', others: 0 } });
    expect(prerequisiteNote(course, standing({ ...locked, missingPrerequisites: ['ZZ100'] }))).toBeNull();
  });
});
