import type { CourseState } from '../components/course-state.js';
import type { CourseStanding, CurriculumCourse } from '../curriculum/api.js';

const missingState = ({ missingPrerequisites }: CourseStanding): CourseState => ({
  kind: 'locked',
  courseCode: missingPrerequisites[0],
  others: Math.max(0, missingPrerequisites.length - 1),
});

export function stateOfStanding(standing: CourseStanding | null): CourseState | null {
  if (!standing) return null;
  if (standing.transcriptStatus === 'passed') return { kind: 'passed' };
  if (standing.transcriptStatus === 'in_progress') return { kind: 'inProgress' };
  if (standing.transcriptStatus === 'failed') return { kind: 'failed' };
  return standing.readiness === 'locked' ? missingState(standing) : { kind: 'notTaken' };
}

export type PrerequisiteNote = { met: true } | { met: false; missing: CourseState };

export function prerequisiteNote(course: CurriculumCourse, standing: CourseStanding | null): PrerequisiteNote | null {
  if (standing?.readiness === 'available') return course.prerequisites?.length ? { met: true } : null;
  if (standing?.readiness === 'locked' && standing.transcriptStatus) return { met: false, missing: missingState(standing) };
  return null;
}
