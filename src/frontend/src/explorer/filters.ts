import { computed, shallowRef, watch, type Ref } from 'vue';
import { useRoute, useRouter, type LocationQuery } from 'vue-router';
import { REQUIREMENT_GROUP_KINDS, type CourseStanding, type CurriculumCourse, type RequirementGroup, type RequirementGroupKind } from '../curriculum/api.js';
import { matches } from '../curriculum/present.js';

export const STATUS_FILTERS = ['notPassed', 'available', 'inProgress', 'failed', 'passed'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export interface CourseFilters {
  search: string;
  group: string | null;
  status: StatusFilter | null;
  kind: RequirementGroupKind | null;
}

const NO_FILTERS: CourseFilters = { search: '', group: null, status: null, kind: null };

const HAS_STATUS: Record<StatusFilter, (standing: CourseStanding) => boolean> = {
  notPassed: (standing) => standing.transcriptStatus !== 'passed',
  available: (standing) => standing.readiness === 'available',
  inProgress: (standing) => standing.transcriptStatus === 'in_progress',
  failed: (standing) => standing.transcriptStatus === 'failed',
  passed: (standing) => standing.transcriptStatus === 'passed',
};

type QueryValue = LocationQuery[string] | undefined;
const textOf = (value: QueryValue): string | null => (typeof value === 'string' && value ? value : null);
const choiceOf = <T extends string>(choices: readonly T[], value: QueryValue): T | null => choices.find((choice) => choice === value) ?? null;

const filtersIn = (query: LocationQuery): CourseFilters => ({
  search: textOf(query.q) ?? '',
  group: textOf(query.group),
  status: choiceOf(STATUS_FILTERS, query.status),
  kind: choiceOf(REQUIREMENT_GROUP_KINDS, query.kind),
});
const queryOf = (filters: CourseFilters) => ({
  q: filters.search || undefined,
  group: filters.group ?? undefined,
  status: filters.status ?? undefined,
  kind: filters.kind ?? undefined,
});

export type StandingOf = (course: CurriculumCourse) => CourseStanding | null;

const countCourses = (lists: readonly (readonly CurriculumCourse[])[]): number => new Set(lists.flat().map((course) => course.code)).size;

export function useCourseFilters(groups: Readonly<Ref<readonly RequirementGroup[]>>, standingOf: StandingOf) {
  const route = useRoute();
  const router = useRouter();
  const asked = shallowRef(filtersIn(route.query));

  watch(
    () => route.query,
    (query) => {
      if (route.name === 'explorer') asked.value = filtersIn(query);
    },
  );

  const filters = computed<CourseFilters>(() => ({
    ...asked.value,
    group: groups.value.some((group) => group.id === asked.value.group) ? asked.value.group : null,
  }));
  const active = computed(() => Object.values(filters.value).some(Boolean));

  const query = () => ({ ...route.query, ...queryOf(asked.value) });
  function change(patch: Partial<CourseFilters>): void {
    asked.value = { ...asked.value, ...patch };
    void router.replace({ name: 'explorer', query: query(), hash: route.hash });
  }

  const inEveryStatus = computed(() => {
    const { search, group: chosen, kind } = filters.value;
    return groups.value
      .filter((group) => (!chosen || group.id === chosen) && (!kind || group.kind === kind))
      .map((group) => ({ group, courses: group.courses.filter((course) => matches(search, course.code, course.nameVi, course.nameEn)) }));
  });
  const withStatus = (courses: readonly CurriculumCourse[], status: StatusFilter): CurriculumCourse[] =>
    courses.filter((course) => {
      const standing = standingOf(course);
      return standing !== null && HAS_STATUS[status](standing);
    });

  const shown = computed(() => {
    const { status } = filters.value;
    return inEveryStatus.value
      .map(({ group, courses }) => ({ group, courses: status ? withStatus(courses, status) : courses }))
      .filter(({ courses }) => courses.length > 0);
  });
  const count = computed(() => countCourses(shown.value.map(({ courses }) => courses)));
  const statusCounts = computed(
    () => Object.fromEntries(STATUS_FILTERS.map((status) => [status, countCourses(inEveryStatus.value.map(({ courses }) => withStatus(courses, status)))])) as Record<StatusFilter, number>,
  );

  return { filters, active, query, change, clear: () => change(NO_FILTERS), shown, count, statusCounts };
}
