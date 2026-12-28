import { computed, watch } from 'vue';
import { statusOf } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { fetchCurriculum, fetchCurriculumStanding, type Curriculum, type CourseStanding } from '../curriculum/api.js';
import { groupColour, orderGroups } from '../curriculum/present.js';
import { fetchGuides } from '../guides/api.js';
import { useOnboarding } from '../onboarding/store.js';
import type { SearchCourse } from './results.js';

const NOT_FOUND = 404;

type Placed = Omit<SearchCourse, 'standing'>;

function coursesByCode(curriculum: Curriculum): Placed[] {
  const byCode = new Map<string, Placed>();
  for (const group of orderGroups(curriculum.requirementGroups)) {
    for (const course of group.courses) if (!byCode.has(course.code)) byCode.set(course.code, { course, group: groupColour(group) });
  }
  return [...byCode.values()].sort((a, b) => a.course.code.localeCompare(b.course.code));
}

async function fetchPlaced(program: string, cohort: number): Promise<Placed[]> {
  try {
    return coursesByCode(await fetchCurriculum(program, cohort));
  } catch (e) {
    if (statusOf(e) === NOT_FOUND) return [];
    throw e;
  }
}

async function fetchStandings(program: string, cohort: number): Promise<ReadonlyMap<string, CourseStanding>> {
  try {
    const { courses } = await fetchCurriculumStanding(program, cohort);
    return new Map(courses.map((standing) => [standing.code, standing]));
  } catch (e) {
    reportFailure('Loading the curriculum standing for search', e);
    return new Map();
  }
}

function useStudentCourses(): () => Promise<SearchCourse[]> {
  const onboarding = useOnboarding();
  let kept: { of: string; placed: Placed[] } | null = null;

  async function placedIn(program: string, cohort: number): Promise<Placed[]> {
    const of = `${program}-${cohort}`;
    if (kept?.of !== of) kept = { of, placed: await fetchPlaced(program, cohort) };
    return kept.placed;
  }

  return async () => {
    const { program, cohort } = await onboarding.load();
    if (!program || !cohort) return [];
    const [placed, standings] = await Promise.all([placedIn(program, cohort), fetchStandings(program, cohort)]);
    return placed.map((entry) => ({ ...entry, standing: standings.get(entry.course.code) ?? null }));
  };
}

export function useSearchLists(open: () => boolean) {
  let opened = false;
  const whenOpened = <T>(load: () => Promise<T>) => async (): Promise<T | null> => (opened ? load() : null);
  const courses = useAsyncLoad('the courses for search', whenOpened(useStudentCourses()));
  const guides = useAsyncLoad('the guides for search', whenOpened(fetchGuides));

  watch(
    open,
    (now) => {
      if (!now) return;
      opened = true;
      void courses.reload();
      if (guides.data.value === null) void guides.reload();
    },
    { immediate: true },
  );

  const failed = computed(() => ({ courses: courses.status.value === 'failed', guides: guides.status.value === 'failed' }));

  function retryFailed(): void {
    if (failed.value.courses) void courses.reload();
    if (failed.value.guides) void guides.reload();
  }

  return { courses, guides, failed, retryFailed };
}
