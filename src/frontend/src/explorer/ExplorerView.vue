<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { newestOnly, reportFailure, useAsyncLoad } from '../async-load.js';
import CourseTile from '../components/CourseTile.vue';
import EmptyState from '../components/EmptyState.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ProgressBar from '../components/ProgressBar.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import {
  fetchCurriculum,
  fetchCurriculumStanding,
  type Course,
  type CourseStanding,
  type CurriculumCourse,
  type RequirementGroup,
} from '../curriculum/api.js';
import { courseName as nameIn, fold, groupColour, localGroupName, localGroupNotes, matches, orderGroups } from '../curriculum/present.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { useProgramChoices } from '../onboarding/answers.js';
import { useOnboarding } from '../onboarding/store.js';
import { prefersReducedMotion } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import CourseDrawer from './CourseDrawer.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import PrerequisiteGraph from './PrerequisiteGraph.vue';
import { inStandingOrder, unlockedBy } from './readiness.js';
import StandingChip from './StandingChip.vue';

const SKELETON_GROUPS = 3;
const SKELETON_TILES = 8;

const onboarding = useOnboarding();
const locale = useLocale();
const m = useMessages(EXPLORER_MESSAGES);
const route = useRoute();
const router = useRouter();

const { programs, choices: allChoices, cohorts, programName } = useProgramChoices(() => selection.value?.program ?? null);
const choices = computed(() => allChoices.value.filter((choice) => choice.offered));
const own = computed(() => {
  const answers = onboarding.answers;
  if (answers?.program && answers.cohort) return { program: answers.program, cohort: answers.cohort };
  const first = choices.value[0];
  return first?.cohorts[0] ? { program: first.code, cohort: first.cohorts[0] } : null;
});
const selection = computed(() => {
  const mine = own.value;
  const { program = mine?.program, cohort = mine?.cohort } = route.query;
  if (program === mine?.program && cohort === mine?.cohort) return mine;
  if (programs.status.value !== 'loaded') return null;
  const asked = choices.value.find((choice) => choice.code === program);
  const year = Number(cohort);
  return asked?.cohorts.includes(year) ? { program: asked.code, cohort: year } : mine;
});
const selectionKey = computed(() => (selection.value ? `${selection.value.program}-${selection.value.cohort}` : null));

function pick(program: string, cohort: number): void {
  const query = {
    ...route.query,
    program: program === own.value?.program ? undefined : program,
    cohort: cohort === own.value?.cohort ? undefined : String(cohort),
  };
  void router.replace({ name: 'explorer', query, hash: route.hash });
}
function pickProgram(code: string): void {
  const cohort = choices.value.find((choice) => choice.code === code)?.cohorts[0];
  if (cohort !== undefined) pick(code, cohort);
}
function pickCohort(cohort: number): void {
  if (selection.value) pick(selection.value.program, cohort);
}

let shownCourse: string | null = null;
watch(selectionKey, () => {
  shownCourse = null;
  open.value = null;
  only.value = null;
});

const curriculum = useAsyncLoad(
  'the curriculum',
  async () => (selection.value ? fetchCurriculum(selection.value!.program, selection.value!.cohort) : null),
  selectionKey,
  { oldData: 'dropped with its key' },
);
const heading = ref<HTMLHeadingElement | null>(null);
const curriculumStatus = computed(() => (selection.value ? curriculum.status.value : programs.status.value));

const failedText = computed(() => {
  if (curriculum.status.value !== 'failed') return m.value.programsFailed;
  return statusOf(curriculum.error.value) === 404 ? m.value.noCurriculum : m.value.loadFailed;
});

const retry = runThenFocus(async () => {
  await Promise.all([programs, curriculum].filter((load) => load.status.value === 'failed').map((load) => load.reload()));
}, heading);

const standings = shallowRef<ReadonlyMap<string, CourseStanding> | null>(null);
const standingsSettled = ref(false);
const latestStanding = newestOnly();
watch(
  selectionKey,
  async () => {
    const chosen = selection.value;
    standings.value = null;
    standingsSettled.value = false;
    if (!chosen) {
      latestStanding.drop();
      return;
    }
    const isNewest = latestStanding.start();
    try {
      const { courses } = await fetchCurriculumStanding(chosen.program, chosen.cohort);
      if (!isNewest()) return;
      standings.value = new Map(courses.map((item) => [item.code, item]));
      standingsSettled.value = true;
    } catch (e) {
      if (!isNewest()) return;
      reportFailure('Loading the curriculum standing for the explorer', e);
      standingsSettled.value = true;
    }
  },
  { immediate: true },
);

const standingOf = (course: CurriculumCourse): CourseStanding | null => standings.value?.get(course.code) ?? null;
const isPassed = (course: CurriculumCourse) => standingOf(course)?.transcriptStatus === 'passed';
const status = computed(() => (curriculumStatus.value === 'loaded' && curriculum.data.value && !standingsSettled.value ? 'loading' : curriculumStatus.value));

const query = ref('');
const searchField = ref<HTMLInputElement | null>(null);
const only = ref<string | null>(null);
const groups = computed(() => orderGroups(curriculum.data.value?.requirementGroups ?? []).map((group) => ({ group, colour: groupColour(group) })));
const orderedGroups = computed(() => groups.value.map(({ group }) => group));
const courseName = (course: Course) => nameIn(course, locale.lang);
const shown = computed(() =>
  groups.value
    .filter(({ group }) => !only.value || group.id === only.value)
    .map((entry) => ({ ...entry, courses: inStandingOrder(entry.group.courses.filter((course) => matches(query.value, course.code, course.nameVi, course.nameEn)), standingOf) }))
    .filter((entry) => entry.courses.length > 0),
);
const passedIn = (group: RequirementGroup) => group.courses.filter(isPassed).length;
const ruleOf = (group: RequirementGroup): string => {
  const kind = m.value.kinds[group.kind];
  const nameSaysKind = fold(localGroupName(group, locale.lang)).includes(fold(kind));
  return [nameSaysKind ? null : kind, m.value.creditRule(group.kind, group.creditsTotal, group.creditsTotalMin)].filter((part) => part !== null).join(' · ');
};
const saysMoreThanTheCount = (group: RequirementGroup) => {
  const notes = localGroupNotes(group, locale.lang);
  return notes !== null && notes.replace(/\.$/, '') !== m.value.countInSchoolText(group.courses.length);
};

function clearFilters(): void {
  query.value = '';
  only.value = null;
  void focusOnceRendered(searchField);
}

const openGroups = ref<ReadonlySet<string>>(new Set());
const allPassed = (group: RequirementGroup) => group.courses.every(isPassed);
const firstUnfinished = (): RequirementGroup | undefined => {
  const unfinished = orderedGroups.value.filter((group) => group.courses.length > 0 && !allPassed(group));
  return unfinished.find((group) => group.kind === 'compulsory') ?? unfinished[0];
};
const openOnlyTheFirstUnfinished = (): void => {
  const first = firstUnfinished();
  openGroups.value = new Set(first ? [first.id] : []);
};
function filterTo(groupId: string | null): void {
  only.value = groupId;
  if (groupId) openGroups.value = new Set([...openGroups.value, groupId]);
}
const groupsWithOpenRule = ref<ReadonlySet<string>>(new Set());
const toggled = (set: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};
watch(
  status,
  (now) => {
    if (now !== 'loaded') return;
    if (query.value) openGroups.value = new Set(orderedGroups.value.map((group) => group.id));
    else openOnlyTheFirstUnfinished();
  },
  { immediate: true, flush: 'sync' },
);
let openBeforeSearch: ReadonlySet<string> | null = null;
watch(query, (now, previous) => {
  if (now) {
    if (!previous) openBeforeSearch = openGroups.value;
    openGroups.value = new Set(orderedGroups.value.map((group) => group.id));
  } else if (openBeforeSearch) {
    openGroups.value = openBeforeSearch;
    openBeforeSearch = null;
  }
}, { flush: 'sync' });

const firstEntrance = ref(true);
const graphDrawn = ref(false);

const courseCount = computed(() => new Set(groups.value.flatMap(({ group }) => group.courses.map((course) => course.code))).size);

const open = shallowRef<{ course: CurriculumCourse; colour: GroupId } | null>(null);
let openedFrom: HTMLElement | null = null;
function openCourse(course: CurriculumCourse, colour: GroupId, tile: HTMLElement): void {
  openedFrom = tile;
  open.value = { course, colour };
}
const placeOf = (code: string) => {
  for (const { group, colour } of groups.value) {
    const course = group.courses.find((item) => item.code === code);
    if (course) return { course, colour };
  }
  return null;
};
const courseOf = (code: string) => placeOf(code)?.course ?? null;
function openLinkedCourse(code: string): void {
  open.value = placeOf(code) ?? open.value;
}
async function closeCourse(): Promise<void> {
  open.value = null;
  await nextTick();
  openedFrom?.focus();
  openedFrom = null;
}
const openUnlocks = computed(() => (open.value ? unlockedBy(orderedGroups.value, open.value.course.code) : []));

const graphActive = computed(() => route.hash === '#graph');
const listTab = ref<HTMLButtonElement>();
const graphTab = ref<HTMLButtonElement>();
const listPanel = ref<HTMLElement>();
const graphPanel = ref<HTMLElement>();

function focusTab(graph: boolean): void {
  (graph ? graphTab.value : listTab.value)?.focus({ preventScroll: true });
}

const switchedByKeyboard = ref(false);
async function switchView(graph: boolean, { replace = false }: { replace?: boolean } = {}): Promise<void> {
  await router.push({ name: 'explorer', query: route.query, hash: graph ? '#graph' : '', replace });
  if (graphActive.value === graph) focusTab(graph);
}

watch(graphActive, (graph) => {
  const active = document.activeElement;
  const previousTab = graph ? listTab.value : graphTab.value;
  const previousPanel = graph ? listPanel.value : graphPanel.value;
  if (active === previousTab || previousPanel?.contains(active)) focusTab(graph);
});

async function moveTab(event: KeyboardEvent): Promise<void> {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { key } = event;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
  event.preventDefault();
  const graph = key === 'End' || (key !== 'Home' && !graphActive.value);
  switchedByKeyboard.value = true;
  await switchView(graph, { replace: true });
  switchedByKeyboard.value = false;
}

watch(
  () => route.query.course,
  (code, prev) => {
    if (code === prev) return;
    shownCourse = null;
    if (typeof code === 'string') {
      query.value = '';
      only.value = null;
    }
  },
);
watch(
  () => [route.query.course, status.value, graphActive.value] as const,
  async ([code, loadStatus, graph], previous) => {
    if (graph || typeof code !== 'string') return;
    if (previous?.[2] && previous[0] === code) shownCourse = code;
    if (code === shownCourse || loadStatus !== 'loaded') return;
    const holders = orderedGroups.value.filter((group) => group.courses.some((course) => course.code === code)).map((group) => group.id);
    if (!holders.length) return;
    shownCourse = code;
    openGroups.value = new Set([...openGroups.value, ...holders]);
    await nextTick();
    const el = document.querySelector<HTMLElement>(`.ex-groups:not(.swap-leave-active) [data-test="course-${CSS.escape(code)}"]`);
    if (!el) return;
    const calm = prefersReducedMotion();
    el.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    if (calm) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    el.addEventListener('animationend', () => el.classList.remove('flash'), { once: true });
  },
  { immediate: true },
);

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="page explorer-page">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
        <p class="summary" data-test="summary">
          <template v-if="curriculum.data.value">{{ m.summary(courseCount, curriculum.data.value.totalCreditsMin) }}</template>
        </p>
      </div>
      <div class="head-actions">
        <LoadFailed v-if="programs.status.value === 'failed' && status !== 'failed'" :text="m.programsFailed" @retry="retry" />
        <SelectMenu
          v-if="programs.status.value !== 'failed'"
          class="wrap-value pick-program"
          :model-value="selection?.program"
          :aria-label="m.program"
          :options="choices.map((choice) => ({ value: choice.code, label: programName(choice) }))"
          @update:model-value="pickProgram"
        />
        <SelectMenu
          v-if="programs.status.value !== 'failed'"
          class="wrap-value pick-cohort"
          :model-value="selection?.cohort"
          :aria-label="m.cohort"
          :options="cohorts.map((year) => ({ value: year, label: m.cohortOption(year) }))"
          @update:model-value="pickCohort"
        />
        <div class="seg ex-tabs" role="tablist" :aria-label="m.view" @keydown="moveTab">
          <button
            id="explorer-list-tab"
            ref="listTab"
            type="button"
            role="tab"
            aria-controls="explorer-list-panel"
            :aria-selected="!graphActive"
            :tabindex="graphActive ? -1 : 0"
            @click="switchView(false)"
          >{{ m.listTab }}</button>
          <button
            id="graph"
            ref="graphTab"
            type="button"
            role="tab"
            aria-controls="explorer-graph-panel"
            :aria-selected="graphActive"
            :tabindex="graphActive ? 0 : -1"
            @click="switchView(true)"
          >{{ m.graphTab }}</button>
        </div>
      </div>
    </header>

    <div class="ex-views">
      <Transition name="swap" :css="!switchedByKeyboard">
        <section v-show="!graphActive" id="explorer-list-panel" ref="listPanel" class="ex-panel" role="tabpanel" aria-labelledby="explorer-list-tab">
          <div class="card ex-tools">
            <label class="search search-field">
              <span class="sr-only">{{ m.search }}</span>
              <Icon name="search" size="sm" />
              <input ref="searchField" v-model="query" class="input" type="search" :placeholder="m.searchPlaceholder" />
            </label>
            <div class="chips" role="group" :aria-label="m.filter">
              <button class="chip" type="button" :aria-pressed="only === null" @click="filterTo(null)">{{ m.all }}</button>
              <button
                v-for="{ group, colour } in groups"
                :key="group.id"
                class="chip"
                type="button"
                :title="localGroupName(group, locale.lang)"
                :aria-pressed="only === group.id"
                @click="filterTo(only === group.id ? null : group.id)"
              >
                <GroupGlyph :group="colour" size="xs" /><span>{{ localGroupName(group, locale.lang) }}</span>
              </button>
            </div>
          </div>
          <LoadSwap :status="status" :failed-text="failedText" @retry="retry">
            <template #skeleton>
              <div class="ex-groups">
                <div v-for="card in SKELETON_GROUPS" :key="card" class="card flush">
                  <div class="card-head ex-head">
                    <Skeleton shape="block" width="36px" height="36px" />
                    <div class="ex-heading"><Skeleton shape="text" :lines="2" width="240px" /></div>
                  </div>
                  <div class="ex-grid"><Skeleton v-for="tile in SKELETON_TILES" :key="tile" shape="block" height="100px" /></div>
                </div>
              </div>
            </template>
            <div class="ex-swap">
              <Transition name="swap">
                <div :key="only ?? 'all'" class="ex-groups">
                  <Transition v-for="({ group, colour, courses }, i) in shown" :key="group.id" name="list" appear :css="firstEntrance" @after-enter="firstEntrance = false">
                    <section :class="['card', 'flush', 'ex-group', groupClass(colour), { closed: !openGroups.has(group.id) }]" :style="{ '--i': i }" :aria-labelledby="`group-${group.id}`" data-test="group">
                      <div class="card-head ex-head">
                        <GroupGlyph :group="colour" />
                        <div class="ex-heading">
                          <h2 :id="`group-${group.id}`">
                            <button type="button" class="ex-toggle" :aria-expanded="openGroups.has(group.id)" :aria-controls="`courses-${group.id}`" @click="openGroups = toggled(openGroups, group.id)">
                              {{ localGroupName(group, locale.lang) }}
                            </button>
                          </h2>
                          <p v-if="ruleOf(group)" class="small t3 credit-rule">{{ ruleOf(group) }}</p>
                        </div>
                        <button
                          v-if="saysMoreThanTheCount(group)"
                          class="btn sm ghost ex-rule"
                          type="button"
                          :aria-expanded="groupsWithOpenRule.has(group.id)"
                          :aria-controls="`rule-${group.id}`"
                          data-test="official-rule"
                          @click="groupsWithOpenRule = toggled(groupsWithOpenRule, group.id)"
                        >
                          <Icon name="info" size="sm" />{{ m.officialRule }}
                        </button>
                        <ProgressBar
                          v-if="group.kind === 'compulsory' && standings"
                          class="ex-progress"
                          :label="localGroupName(group, locale.lang)"
                          :max="group.courses.length"
                          :value="passedIn(group)"
                          :value-text="m.count(group.courses.length, passedIn(group))"
                          :tone="colour"
                          amount="none"
                        />
                        <span class="meta">{{ m.count(group.courses.length, passedIn(group)) }}</span>
                        <Icon name="down" class="ex-chevron" :class="{ turned: openGroups.has(group.id) }" />
                      </div>
                      <div v-if="saysMoreThanTheCount(group)" :id="`rule-${group.id}`" class="collapse" :class="{ open: groupsWithOpenRule.has(group.id) }">
                        <div><p class="small t2 notes">{{ localGroupNotes(group, locale.lang) }}</p></div>
                      </div>
                      <div :id="`courses-${group.id}`" class="collapse ex-body" :class="{ open: openGroups.has(group.id) }" :inert="!openGroups.has(group.id) || undefined">
                        <div>
                          <ul class="ex-grid">
                            <li v-for="course in courses" :key="course.code">
                              <CourseTile
                                as="button"
                                :code="course.code"
                                :name="courseName(course)"
                                :credits="course.credits"
                                :group="colour"
                                whole-name
                                :data-test="`course-${course.code}`"
                                @click="openCourse(course, colour, $event.currentTarget as HTMLElement)"
                              >
                                <template v-if="standingOf(course)?.transcriptStatus || standingOf(course)?.readiness" #status>
                                  <StandingChip
                                    v-if="standingOf(course)?.transcriptStatus"
                                    :standing="standingOf(course)!.transcriptStatus!"
                                    data-test="transcript-status"
                                    :data-status="standingOf(course)!.transcriptStatus!"
                                  />
                                  <StandingChip v-if="standingOf(course)?.readiness === 'locked'" standing="locked" data-test="course-readiness" data-readiness="locked" />
                                  <span v-else-if="standingOf(course)?.readiness" class="sr-only" data-test="course-readiness" :data-readiness="standingOf(course)!.readiness!">{{ m.standings.available }}</span>
                                </template>
                              </CourseTile>
                            </li>
                          </ul>
                        </div>
                      </div>
                    </section>
                  </Transition>
                </div>
              </Transition>
            </div>
          </LoadSwap>
          <StatusRegion>
            <div v-if="status === 'loaded' && curriculum.data.value && shown.length === 0" class="card empty">
              <EmptyState icon="search" :title="m.noMatch">
                <button class="btn" type="button" data-test="clear-filters" @click="clearFilters">{{ m.clearFilters }}</button>
              </EmptyState>
            </div>
          </StatusRegion>
        </section>
      </Transition>
      <Transition name="swap" :css="!switchedByKeyboard">
        <section v-show="graphActive" id="explorer-graph-panel" ref="graphPanel" class="ex-panel" role="tabpanel" aria-labelledby="graph">
          <LoadSwap v-if="graphActive" :status="curriculumStatus" :failed-text="failedText" @retry="retry">
            <template #skeleton><Skeleton shape="block" height="320px" /></template>
            <PrerequisiteGraph
              v-if="curriculum.data.value"
              :groups="orderedGroups"
              :draw="!graphDrawn"
              @drawn="graphDrawn = true"
              @open="(course, group, trigger) => openCourse(course, groupColour(group), trigger)"
            />
          </LoadSwap>
        </section>
      </Transition>
    </div>

    <CourseDrawer
      :course="open?.course ?? null"
      :cohort-year="curriculum.data.value?.cohortYear ?? null"
      :group="open?.colour ?? null"
      :curriculum-code="curriculum.data.value?.code ?? null"
      :standing="open ? standingOf(open.course) : null"
      :unlocks="openUnlocks"
      :course-of="courseOf"
      @open="openLinkedCourse"
      @close="closeCourse"
    />
  </div>
</template>

<style scoped>
.summary { min-height: 1lh; }
.explorer-page .head-actions { flex: 1 1 100%; align-items: center; }
.pick-program { flex: 0 1 auto; min-width: 200px; }
.pick-cohort { flex: 0 0 150px; }
.ex-tabs { margin-left: auto; }
.ex-tabs button[aria-selected='true'] { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); outline: 1px solid var(--edge); }
.ex-tabs button:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.ex-views, .ex-swap { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.ex-views > *, .ex-swap > * { grid-area: 1 / 1; min-width: 0; }
.ex-panel, .ex-groups { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; }
.ex-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; padding: 12px 16px; }
.search { flex: 1 1 220px; max-width: 320px; }
.chips { flex: 1 1 560px; display: flex; flex-wrap: wrap; gap: 4px 8px; min-width: 0; }
.chips .chip { max-width: 100%; }
.chips .chip > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ex-group.closed, .ex-group:not(.closed) .ex-head { position: relative; }
.ex-head { flex-wrap: nowrap; padding-bottom: 14px; }
.ex-heading { flex: 1; min-width: 0; }
.ex-toggle { padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
.ex-toggle::after { content: ''; position: absolute; inset: 0; border-radius: var(--r); }
.ex-toggle:focus-visible { outline: none; }
.ex-toggle:focus-visible::after { outline: 2px solid var(--info); outline-offset: -2px; }
.credit-rule::first-letter { text-transform: uppercase; }
.ex-progress { flex: 0 0 140px; }
.ex-body > div { visibility: visible; opacity: 1; min-height: 92px; }
.ex-body:not(.open) > div { mask-image: linear-gradient(#000 30%, transparent); }
.ex-rule { position: relative; z-index: 1; }
.ex-head .meta { flex: none; }
.ex-chevron { color: var(--ink-3); transition: transform var(--dur-medium) var(--ease-move); }
.ex-chevron.turned { transform: rotate(180deg); }
.notes { padding: 0 22px 14px; max-width: 80ch; }
.ex-grid { list-style: none; margin: 0; padding: 0 22px 22px; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
@media (hover: hover) { :is(.ex-head, .ex-group.closed):hover .ex-chevron { color: var(--ink); } }
@media (min-width: 961px) {
  .ex-tools { position: sticky; top: 12px; z-index: 5; }
  .ex-grid .course-tile, .ex-toggle { scroll-margin-top: 140px; }
}
@media (max-width: 620px) {
  .pick-program, .search { flex: 1 1 100%; max-width: none; }
  .pick-cohort { flex: 1 1 100%; }
  .chips { flex-basis: 100%; flex-wrap: nowrap; overflow-x: auto; margin-inline: -16px; padding: 4px 16px; scrollbar-width: none; }
  .chips .chip { flex: none; max-width: 78vw; }
  .ex-tabs { flex: 1 1 100%; margin-left: 0; }
  .ex-tabs button { flex: 1; justify-content: center; }
  .ex-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 12px; padding: 16px 16px 12px; }
  .ex-chevron { grid-column: 3; grid-row: 1; }
  .ex-progress { grid-column: 2 / -1; grid-row: 2; }
  .ex-head .meta { grid-column: 2; grid-row: 3; margin: 0; }
  .ex-rule { grid-column: 2 / -1; grid-row: 4; justify-self: start; margin-left: -12px; }
  .notes { padding: 0 16px 12px; }
  .ex-grid { grid-template-columns: 1fr; gap: 8px; padding: 0 16px 16px; }
}
</style>
