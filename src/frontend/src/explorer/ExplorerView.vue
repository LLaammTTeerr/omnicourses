<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { newestOnly, reportFailure, useAsyncLoad } from '../async-load.js';
import { vGlide } from '../components/glide.js';
import { shownState } from '../components/course-state.js';
import CourseTile from '../components/CourseTile.vue';
import EmptyState from '../components/EmptyState.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ProgressBar from '../components/ProgressBar.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { runThenFocus } from '../focus.js';
import {
  fetchCurriculum,
  fetchCurriculumStanding,
  type Course,
  type CourseStanding,
  type CurriculumCourse,
  type RequirementGroup,
} from '../curriculum/api.js';
import { courseName as nameIn, fold, groupColour, localGroupName, localGroupNotes, orderGroups } from '../curriculum/present.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { useProgramChoices } from '../onboarding/answers.js';
import { useOnboarding } from '../onboarding/store.js';
import { prefersReducedMotion } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import { prerequisiteNote, stateOfStanding } from './course-tile-state.js';
import CourseDrawer from './CourseDrawer.vue';
import ExplorerFilters from './ExplorerFilters.vue';
import { useCourseFilters, type CourseFilters } from './filters.js';
import { EXPLORER_MESSAGES } from './messages.js';
import PrerequisiteGraph from './PrerequisiteGraph.vue';
import { inStandingOrder, unlockedBy } from './readiness.js';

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
    ...filteredQuery(),
    program: program === own.value?.program ? undefined : program,
    cohort: cohort === own.value?.cohort ? undefined : String(cohort),
    group: undefined,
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
const stateOf = (course: CurriculumCourse) => stateOfStanding(standingOf(course));
const isPassed = (course: CurriculumCourse) => standingOf(course)?.transcriptStatus === 'passed';
const status = computed(() => (curriculumStatus.value === 'loaded' && curriculum.data.value && !standingsSettled.value ? 'loading' : curriculumStatus.value));

const groups = computed(() => orderGroups(curriculum.data.value?.requirementGroups ?? []));
const { filters, active: filtered, query: filteredQuery, change, clear, shown, count, statusCounts } = useCourseFilters(groups, standingOf);
const loaded = computed(() => status.value === 'loaded' && curriculum.data.value !== null);
const noMatch = computed(() => loaded.value && shown.value.length === 0);
const filterGroups = computed(() => groups.value.map((group) => ({ id: group.id, name: localGroupName(group, locale.lang), colour: groupColour(group) })));
const courseName = (course: Course) => nameIn(course, locale.lang);
const passedIn = (group: RequirementGroup) => group.courses.filter(isPassed).length;
const showsShare = (group: RequirementGroup) => group.kind === 'compulsory' && standings.value !== null;
const ruleOf = (group: RequirementGroup): string => {
  const kind = m.value.kinds[group.kind];
  const nameSaysKind = fold(localGroupName(group, locale.lang)).includes(fold(kind));
  return [nameSaysKind ? null : kind, m.value.creditRule(group.kind, group.creditsTotal, group.creditsTotalMin)].filter((part) => part !== null).join(' · ');
};
const schoolTextOf = (groupId: string): string | null => {
  const group = groups.value.find(({ id }) => id === groupId);
  const notes = group ? localGroupNotes(group, locale.lang) : null;
  return notes?.replace(/\.$/, '') === m.value.countInSchoolText(group?.courses.length ?? 0) ? null : notes;
};
const noteOf = (course: CurriculumCourse): string | null => {
  const note = prerequisiteNote(course, standingOf(course));
  if (!note) return null;
  return note.met ? m.value.standings.available : shownState(note.missing, locale.lang).text;
};

const filterBar = ref<InstanceType<typeof ExplorerFilters> | null>(null);
const list = ref<HTMLElement | null>(null);
async function changeFilters(patch: Partial<CourseFilters>): Promise<void> {
  change(patch);
  await nextTick();
  if (list.value && list.value.getBoundingClientRect().top < 0) list.value.scrollIntoView?.({ block: 'start' });
}
async function clearFilters(): Promise<void> {
  clear();
  await nextTick();
  filterBar.value?.focus();
}

const firstEntrance = ref(true);
const graphDrawn = ref(false);

const open = shallowRef<{ course: CurriculumCourse; colour: GroupId } | null>(null);
let openedFrom: HTMLElement | null = null;
function openCourse(course: CurriculumCourse, colour: GroupId, tile: HTMLElement): void {
  openedFrom = tile;
  open.value = { course, colour };
}
const placeOf = (code: string) => {
  for (const group of groups.value) {
    const course = group.courses.find((item) => item.code === code);
    if (course) return { course, colour: groupColour(group) };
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
const openUnlocks = computed(() => (open.value ? unlockedBy(groups.value, open.value.course.code) : []));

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
  await router.push({ name: 'explorer', query: filteredQuery(), hash: graph ? '#graph' : '', replace });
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
  () => {
    shownCourse = null;
  },
);
watch(
  () => [route.query.course, status.value, graphActive.value] as const,
  async ([code, loadStatus, graph], previous) => {
    if (graph || typeof code !== 'string') return;
    if (previous?.[2] && previous[0] === code) shownCourse = code;
    if (code === shownCourse || loadStatus !== 'loaded') return;
    if (!placeOf(code)) return;
    shownCourse = code;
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
          <template v-if="curriculum.data.value">{{ m.summary(curriculum.data.value.totalCreditsMin) }}</template>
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
        <div v-glide class="seg ex-tabs" role="tablist" :aria-label="m.view" @keydown="moveTab">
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
        <section v-show="!graphActive" id="explorer-list-panel" ref="listPanel" :class="['ex-panel', { 'no-match': noMatch }]" role="tabpanel" aria-labelledby="explorer-list-tab">
          <ExplorerFilters
            ref="filterBar"
            class="ex-bar"
            :filters="filters"
            :active="filtered"
            :groups="filterGroups"
            :status-counts="loaded && standings ? statusCounts : null"
            :count="loaded ? count : null"
            @change="changeFilters"
            @clear="clearFilters"
          />
          <LoadSwap :status="status" :failed-text="failedText" @retry="retry">
            <template #skeleton>
              <div class="ex-groups">
                <div v-for="card in SKELETON_GROUPS" :key="card" class="card flush">
                  <div class="figure-row no-bar ex-head"><Skeleton class="row-lead" shape="block" width="26px" height="26px" /><Skeleton class="row-name" shape="text" width="240px" /></div>
                  <div class="ex-grid"><Skeleton v-for="tile in SKELETON_TILES" :key="tile" shape="block" height="calc(84px + var(--name-lines) * 19px)" /></div>
                </div>
              </div>
            </template>
            <div ref="list" class="ex-swap">
              <Transition name="swap">
                <div :key="[filters.group, filters.status, filters.kind].join()" class="ex-groups">
                  <Transition v-for="({ group, courses }, i) in shown" :key="group.id" name="list" appear :css="firstEntrance" @after-enter="firstEntrance = false">
                    <section class="card flush ex-group" :style="{ '--i': i }" :aria-labelledby="`group-${group.id}`" data-test="group">
                      <div :class="['figure-row', 'ex-head', { 'no-bar': !showsShare(group) }]">
                        <GroupGlyph class="row-lead" :group="groupColour(group)" size="sm" />
                        <div class="row-name ex-name">
                          <h2 :id="`group-${group.id}`">{{ localGroupName(group, locale.lang) }}</h2>
                          <span v-if="ruleOf(group)" class="credit-rule">{{ ruleOf(group) }}</span>
                        </div>
                        <ProgressBar
                          v-if="showsShare(group)"
                          class="row-bar"
                          :label="localGroupName(group, locale.lang)"
                          :max="group.courses.length"
                          :value="passedIn(group)"
                          :value-text="m.passedOf(passedIn(group), group.courses.length)"
                          :tone="groupColour(group)"
                          amount="none"
                        />
                        <span v-if="standings" class="figure ex-figure" data-test="group-figure"
                          ><b>{{ passedIn(group) }}</b><span :class="{ unit: !showsShare(group) }">{{ showsShare(group) ? `/${group.courses.length} ${m.passedUnit}` : ` ${m.passedUnit}` }}</span></span
                        >
                      </div>
                      <ul class="ex-grid">
                        <li v-for="course in inStandingOrder(courses, standingOf)" :key="course.code">
                          <CourseTile
                            as="button"
                            :code="course.code"
                            :name="courseName(course)"
                            :credits="course.credits"
                            :group="groupColour(group)"
                            :state="stateOf(course)"
                            whole-name
                            :data-test="`course-${course.code}`"
                            @click="openCourse(course, groupColour(group), $event.currentTarget as HTMLElement)"
                          >
                            <template v-if="noteOf(course)" #trailing><span class="ex-note" aria-hidden="true">{{ noteOf(course) }}</span></template>
                            <span v-if="standingOf(course)?.readiness" class="sr-only" data-test="course-readiness" :data-readiness="standingOf(course)!.readiness!">{{ m.standings[standingOf(course)!.readiness!] }}</span>
                          </CourseTile>
                        </li>
                      </ul>
                    </section>
                  </Transition>
                </div>
              </Transition>
            </div>
          </LoadSwap>
          <StatusRegion>
            <div v-if="noMatch" class="card empty">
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
              :groups="groups"
              :state-of="stateOf"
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
      :group-of="(code: string) => placeOf(code)?.colour ?? null"
      :curriculum-code="curriculum.data.value?.code ?? null"
      :standing="open ? standingOf(open.course) : null"
      :unlocks="openUnlocks"
      :course-of="courseOf"
      :school-text-of="schoolTextOf"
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
@media (min-width: 961px) { .ex-bar { position: sticky; top: 12px; z-index: 5; } }
.no-match { gap: 0; }
.no-match .empty { margin-top: 16px; }
.ex-head:not(.no-bar) { --row-bar: 160px; }
.ex-head { --row-figure: 124px; min-height: 60px; padding-inline: var(--inset); }
.ex-name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; }
.credit-rule { font-size: var(--fs-sm); font-weight: 400; color: var(--ink-2); }
.credit-rule::first-letter { text-transform: uppercase; }
.ex-figure { grid-column: figure-start / chevron-end; grid-template-columns: minmax(0, 1fr) 5.6em; }
.ex-note { padding-right: 8px; font-size: var(--fs-xs); font-weight: 600; line-height: var(--label-line); white-space: nowrap; }
.ex-grid { --name-lines: 3; list-style: none; margin: 0; padding: 4px var(--inset) var(--inset); display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.ex-grid .course-tile { grid-template-rows: 22px minmax(calc(var(--name-lines) * 1lh), 1fr) var(--line-height); }
.ex-grid > li { container-type: inline-size; }
.ex-swap, .ex-grid .course-tile { scroll-margin-top: 90px; }
@container (max-width: 190px) { .ex-note { display: none; } }
@media (max-width: 960px) {
  .ex-bar { --above-last-row: calc(12px + 2 * (var(--control) + 8px)); position: sticky; top: calc(var(--topbar-height, 55px) - var(--above-last-row) + 7px); z-index: 5; }
  .ex-swap, .ex-grid .course-tile { scroll-margin-top: 60px; }
}
@media (max-width: 760px) { .ex-head { --row-figure: 96px; column-gap: 12px; } }
@media (max-width: 620px) {
  .pick-program, .pick-cohort, .ex-tabs { flex: 1 1 100%; }
  .ex-tabs { margin-left: 0; }
  .ex-tabs button { flex: 1; justify-content: center; }
  .ex-grid { --name-lines: 4; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
}
</style>
