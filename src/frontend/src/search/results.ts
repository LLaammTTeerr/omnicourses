import type { CourseState } from '../components/course-state.js';
import type { CourseStanding, CurriculumCourse } from '../curriculum/api.js';
import type { GroupId } from '../groups.js';
import type { GuideListItem } from '../guides/api.js';
import type { MenuEntry } from '../route-meta.js';
import { bestFirst, type Searchable } from './match.js';

export const RESULTS_PER_GROUP = 5;
export const RESULTS_WHEN_ALONE = 8;

export interface SearchScreen extends Pick<MenuEntry, 'icon' | 'label'> {
  route: string;
}

export interface SearchCourse {
  course: Pick<CurriculumCourse, 'code' | 'nameVi' | 'nameEn'>;
  group: GroupId;
  standing: Omit<CourseStanding, 'code'> | null;
}

const STATE_OF_TRANSCRIPT = { passed: 'passed', in_progress: 'inProgress', failed: 'failed' } as const;

export function courseStateOf(standing: SearchCourse['standing']): CourseState | null {
  if (!standing) return null;
  if (standing.transcriptStatus) return { kind: STATE_OF_TRANSCRIPT[standing.transcriptStatus] };
  if (standing.readiness !== 'locked') return { kind: 'notTaken' };
  const [courseCode, ...others] = standing.missingPrerequisites;
  return { kind: 'locked', courseCode, others: others.length };
}

export type Result =
  | { kind: 'screen'; id: string; screen: SearchScreen }
  | { kind: 'course'; id: string; entry: SearchCourse }
  | { kind: 'guide'; id: string; guide: GuideListItem };

export type ResultGroupId = 'recent' | 'screens' | 'courses' | 'guides';

export interface ResultGroup {
  id: ResultGroupId;
  results: Result[];
  rest: number;
  loading: boolean;
}

export interface SearchLists {
  screens: readonly SearchScreen[];
  courses: readonly SearchCourse[] | null;
  guides: readonly GuideListItem[] | null;
  coursesLoading: boolean;
  guidesLoading: boolean;
}

const screenResult = (screen: SearchScreen): Result => ({ kind: 'screen', id: `screen-${screen.route}`, screen });
const courseResult = (entry: SearchCourse): Result => ({ kind: 'course', id: `course-${entry.course.code}`, entry });
const guideResult = (guide: GuideListItem): Result => ({ kind: 'guide', id: `guide-${guide.id}`, guide });

const screenText = ({ label }: SearchScreen): Searchable => ({ names: Object.values(label) });
const courseText = ({ course }: SearchCourse): Searchable => ({ code: course.code, names: [course.nameVi, course.nameEn] });
const guideText = ({ texts }: GuideListItem): Searchable => ({ names: Object.values(texts).map((text) => text?.title) });

const whole = (id: ResultGroupId, results: Result[], loading = false): ResultGroup => ({ id, results, rest: 0, loading });
const limited = (group: ResultGroup, limit: number): ResultGroup => ({ ...group, results: group.results.slice(0, limit), rest: Math.max(0, group.results.length - limit) });
const hasSomethingToShow = (group: ResultGroup): boolean => group.loading || group.results.length > 0;

function beforeTyping({ screens, courses, guides }: SearchLists, recentIds: readonly string[]): ResultGroup[] {
  const known = new Map([...(courses ?? []).map(courseResult), ...(guides ?? []).map(guideResult)].map((result) => [result.id, result]));
  const recent = recentIds.flatMap((id) => known.get(id) ?? []);
  return [whole('recent', recent), whole('screens', screens.map(screenResult))].filter(hasSomethingToShow);
}

function matching(query: string, { screens, courses, guides, coursesLoading, guidesLoading }: SearchLists): ResultGroup[] {
  const found = [
    whole('screens', bestFirst(query, screens, screenText).map(screenResult)),
    whole('courses', bestFirst(query, courses ?? [], courseText).map(courseResult), coursesLoading),
    whole('guides', bestFirst(query, guides ?? [], guideText).map(guideResult), guidesLoading),
  ].filter(hasSomethingToShow);
  return found.map((group) => limited(group, found.length === 1 ? RESULTS_WHEN_ALONE : RESULTS_PER_GROUP));
}

export function resultGroups(query: string, lists: SearchLists, recentIds: readonly string[]): ResultGroup[] {
  return query.trim() ? matching(query, lists) : beforeTyping(lists, recentIds);
}
