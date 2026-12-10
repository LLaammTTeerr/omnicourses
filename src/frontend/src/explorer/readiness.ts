import type { CourseStanding, CurriculumCourse, RequirementGroup } from '../curriculum/api.js';

const PLACES_IN_A_GROUP = ['in_progress', 'available', 'locked', 'not_checked', 'passed'] as const;
type PlaceInAGroup = (typeof PLACES_IN_A_GROUP)[number];

function placeOf(standing: CourseStanding | null): PlaceInAGroup {
  if (standing?.transcriptStatus === 'in_progress' || standing?.transcriptStatus === 'passed') return standing.transcriptStatus;
  return standing?.readiness ?? 'not_checked';
}

export const inStandingOrder = <C extends CurriculumCourse>(courses: readonly C[], standingOf: (course: C) => CourseStanding | null): C[] =>
  [...courses].sort((a, b) => PLACES_IN_A_GROUP.indexOf(placeOf(standingOf(a))) - PLACES_IN_A_GROUP.indexOf(placeOf(standingOf(b))));

export function unlockedBy(groups: readonly RequirementGroup[], courseCode: string): CurriculumCourse[] {
  const seen = new Set<string>();
  const unlocked: CurriculumCourse[] = [];
  for (const group of groups) {
    for (const course of group.courses) {
      if (seen.has(course.code)) continue;
      if (Array.isArray(course.prerequisites) && course.prerequisites.includes(courseCode)) {
        seen.add(course.code);
        unlocked.push(course);
      }
    }
  }
  return unlocked;
}
