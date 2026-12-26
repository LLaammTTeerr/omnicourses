<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { newestOnly, reportFailure, useAsyncLoad } from '../async-load.js';
import SelectMenu from '../components/SelectMenu.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { runThenFocus } from '../focus.js';
import {
  fetchCurriculum,
  fetchCurriculumStanding,
  type Course,
  type CourseStanding,
  type CurriculumCourse,
  type RequirementGroup,
  type TranscriptCourseStatus,
} from '../curriculum/api.js';
import { courseName as nameIn, groupColour, localGroupName, localGroupNotes, matches, orderGroups } from '../curriculum/present.js';
import { GROUPS, groupClass, groupGlyph, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { useProgramChoices } from '../onboarding/answers.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import CourseDrawer from './CourseDrawer.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import PrerequisiteGraph from './PrerequisiteGraph.vue';
import { inStandingOrder, unlockedBy } from './readiness.js';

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
});

const curriculum = useAsyncLoad(
  'the curriculum',
  async () => (selection.value ? fetchCurriculum(selection.value!.program, selection.value!.cohort) : null),
  selectionKey,
);
const heading = ref<HTMLHeadingElement | null>(null);
const loading = computed(() => curriculum.status.value === 'loading' || (!selection.value && programs.status.value === 'loading'));
const failed = computed(() => programs.status.value === 'failed' || curriculum.status.value === 'failed');

const failureText = computed(() => {
  if (curriculum.status.value !== 'failed') return m.value.programsFailed;
  return statusOf(curriculum.error.value) === 404 ? m.value.noCurriculum : m.value.loadFailed;
});

const retry = runThenFocus(async () => {
  await Promise.all([programs, curriculum].filter((load) => load.status.value === 'failed').map((load) => load.reload()));
}, heading);

const standings = shallowRef<ReadonlyMap<string, CourseStanding> | null>(null);
const latestStanding = newestOnly();
watch(
  selectionKey,
  async () => {
    const chosen = selection.value;
    standings.value = null;
    if (!chosen) {
      latestStanding.drop();
      return;
    }
    const isNewest = latestStanding.start();
    try {
      const { courses } = await fetchCurriculumStanding(chosen.program, chosen.cohort);
      if (!isNewest()) return;
      standings.value = new Map(courses.map((item) => [item.code, item]));
    } catch (e) {
      if (!isNewest()) return;
      reportFailure('Loading the curriculum standing for the explorer', e);
    }
  },
  { immediate: true },
);

const standingOf = (course: CurriculumCourse): CourseStanding | null => standings.value?.get(course.code) ?? null;
const transcriptIcon = (status: TranscriptCourseStatus): IconName => (status === 'passed' ? 'check' : status === 'in_progress' ? 'clock' : 'alert');

const query = ref('');
const only = ref<GroupId | null>(null);
const groups = computed(() => orderGroups(curriculum.data.value?.requirementGroups ?? []).map((group) => ({ group, colour: groupColour(group) })));
const orderedGroups = computed(() => groups.value.map(({ group }) => group));
const colours = computed(() => GROUPS.filter((g) => groups.value.some((entry) => entry.colour === g.id)));
const courseName = (course: Course) => nameIn(course, locale.lang);
const shown = computed(() =>
  groups.value
    .filter(({ colour }) => !only.value || colour === only.value)
    .map((entry) => ({ ...entry, courses: inStandingOrder(entry.group.courses.filter((course) => matches(query.value, course.code, course.nameVi, course.nameEn)), standingOf) }))
    .filter((entry) => entry.courses.length > 0),
);
const courseCount = computed(() => new Set(groups.value.flatMap(({ group }) => group.courses.map((course) => course.code))).size);

const open = shallowRef<{ course: CurriculumCourse; group: { id: GroupId; name: string; nameEn: string | null } } | null>(null);
let openedFrom: HTMLElement | null = null;
function openCourse(course: CurriculumCourse, group: RequirementGroup, colour: GroupId, tile: HTMLElement): void {
  openedFrom = tile;
  open.value = { course, group: { id: colour, name: group.name, nameEn: group.nameEn } };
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
  await switchView(graph, { replace: true });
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
  () => [route.query.course, curriculum.status.value, graphActive.value] as const,
  async ([code, status, graph], previous) => {
    if (graph || typeof code !== 'string') return;
    if (previous?.[2] && previous[0] === code) shownCourse = code;
    if (code === shownCourse || status !== 'loaded') return;
    if (!groups.value.some(({ group }) => group.courses.some((course) => course.code === code))) return;
    shownCourse = code;
    await nextTick();
    const el = document.querySelector<HTMLElement>(`[data-test="course-${CSS.escape(code)}"]`);
    if (!el) return;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
        <p v-if="curriculum.data.value" data-test="summary">
          {{ (locale.lang === 'en' && curriculum.data.value.nameEn) || curriculum.data.value.nameVi }} ·
          {{ m.summary(courseCount, curriculum.data.value.totalCreditsMin) }}
        </p>
      </div>
      <div v-if="programs.status.value !== 'failed'" class="head-actions">
        <div class="field">
          <span class="label">{{ m.program }}</span>
          <SelectMenu
            class="wrap-value"
            :model-value="selection?.program"
            :aria-label="m.program"
            :options="choices.map((choice) => ({ value: choice.code, label: programName(choice) }))"
            @update:model-value="pickProgram"
          />
        </div>
        <div class="field">
          <span class="label">{{ m.cohort }}</span>
          <SelectMenu
            class="wrap-value"
            :model-value="selection?.cohort"
            :aria-label="m.cohort"
            :options="cohorts.map((year) => ({ value: year, label: m.cohortOption(year) }))"
            @update:model-value="pickCohort"
          />
        </div>
      </div>
    </header>

    <div class="ex-tabs" role="tablist" :aria-label="m.view" @keydown="moveTab">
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

    <p v-if="loading" class="t3">{{ m.loading }}</p>
    <div v-else-if="failed" class="callout bad" role="alert">
      <Icon name="alert" />
      <div>
        <p>{{ failureText }}</p>
        <button class="btn sm" type="button" @click="retry">{{ m.retry }}</button>
      </div>
    </div>
    <section
      v-show="!graphActive"
      id="explorer-list-panel"
      ref="listPanel"
      class="ex-panel"
      role="tabpanel"
      aria-labelledby="explorer-list-tab"
    >
      <div class="ex-tools">
        <label class="search">
          <span class="sr-only">{{ m.search }}</span>
          <Icon name="search" size="sm" />
          <input v-model="query" class="input" type="search" :placeholder="m.searchPlaceholder" />
        </label>
        <div class="chips" role="group" :aria-label="m.filter">
          <button class="chip" type="button" :aria-pressed="only === null" @click="only = null">{{ m.all }}</button>
          <button
            v-for="g in colours"
            :key="g.id"
            :class="['chip', 'soft', groupClass(g.id)]"
            type="button"
            :aria-pressed="only === g.id"
            @click="only = only === g.id ? null : g.id"
          >
            <span aria-hidden="true">{{ g.glyph }}</span> {{ g.short[locale.lang] }}
          </button>
        </div>
      </div>
      <template v-if="curriculum.status.value !== 'loading' && curriculum.status.value !== 'failed'">
        <section
          v-for="{ group, colour, courses } in shown"
          :key="group.id"
          :class="['ex-group', groupClass(colour)]"
          :aria-labelledby="`group-${group.id}`"
          data-test="group"
        >
          <div class="ex-group-head">
            <span class="glyph" aria-hidden="true">{{ groupGlyph(colour) }}</span>
            <div>
              <h2 :id="`group-${group.id}`">{{ localGroupName(group, locale.lang) }}</h2>
              <p class="small t3">{{ m.rule(group.kind, group.creditsTotal, group.creditsTotalMin) }} · {{ m.courses(group.courses.length) }}</p>
              <p v-if="group.officialNotes" class="small t2 notes">{{ localGroupNotes(group, locale.lang) }}</p>
            </div>
          </div>
          <ul class="ex-grid">
            <li v-for="course in courses" :key="course.code">
              <button class="tile" type="button" :data-test="`course-${course.code}`" @click="openCourse(course, group, colour, $event.currentTarget as HTMLElement)">
                <span class="top">
                  <span class="k">{{ course.code }}</span>
                  <span class="cr">{{ m.credits(course.credits) }}</span>
                </span>
                <span class="nm">{{ courseName(course) }}</span>
                <span v-if="standingOf(course)?.transcriptStatus || standingOf(course)?.readiness" class="marks">
                  <span
                    v-if="standingOf(course)?.transcriptStatus"
                    :class="['mark', `is-${standingOf(course)!.transcriptStatus}`]"
                    data-test="transcript-status"
                    :data-status="standingOf(course)!.transcriptStatus!"
                  >
                    <Icon :name="transcriptIcon(standingOf(course)!.transcriptStatus!)" size="sm" />{{ m.transcriptStatuses[standingOf(course)!.transcriptStatus!] }}
                  </span>
                  <span
                    v-if="standingOf(course)?.readiness"
                    :class="['mark', `is-${standingOf(course)!.readiness}`]"
                    data-test="course-readiness"
                    :data-readiness="standingOf(course)!.readiness!"
                  >
                    <Icon :name="standingOf(course)!.readiness === 'available' ? 'unlock' : 'lock'" size="sm" />{{ m.readinessStatuses[standingOf(course)!.readiness!] }}
                  </span>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </template>
      <StatusRegion>
        <div v-if="curriculum.data.value && shown.length === 0" class="card empty">
          <b>{{ m.noMatch }}</b>
          <p class="small t2">{{ m.noMatchHint }}</p>
        </div>
      </StatusRegion>
    </section>
    <section v-show="graphActive" id="explorer-graph-panel" ref="graphPanel" role="tabpanel" aria-labelledby="graph">
      <PrerequisiteGraph
        v-if="graphActive && curriculum.status.value === 'loaded' && curriculum.data.value"
        :groups="orderedGroups"
        @open="(course, group, trigger) => openCourse(course, group, groupColour(group), trigger)"
      />
    </section>

    <CourseDrawer
      :course="open?.course ?? null"
      :cohort-year="curriculum.data.value?.cohortYear ?? null"
      :group="open?.group ?? null"
      :standing="open ? standingOf(open.course) : null"
      :unlocks="openUnlocks"
      @close="closeCourse"
    />
  </div>
</template>

<style scoped>
.explorer-page { display: grid; gap: 22px; grid-template-columns: minmax(0, 1fr); }
.explorer-page .head-actions .field { min-width: 160px; }
.ex-panel { display: grid; gap: 22px; min-width: 0; }
.ex-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.ex-tabs button {
  min-height: 44px; padding: 7px 14px; border: 1px solid var(--edge); border-radius: 10px;
  background: var(--surface); color: var(--ink-2); font: inherit; font-weight: 650; cursor: pointer;
}
.ex-tabs button[aria-selected='true'] { border-color: currentColor; background: var(--acc-bg); color: var(--acc-ink); }
.ex-tabs button:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.ex-tools { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; justify-content: space-between; }
.ex-tools .search { position: relative; flex: 1 1 260px; max-width: 380px; display: block; }
.ex-tools .search :deep(.icon) { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--ink-3); }
.ex-tools .search .input { padding-left: 36px; width: 100%; }
.ex-tools .chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ex-tools .chip { cursor: pointer; }
.ex-tools .chip[aria-pressed='true'] { border-color: currentColor; }
.ex-tools .chip:not(.soft)[aria-pressed='true'] { background: var(--ink); color: var(--surface); }
.ex-group { display: grid; gap: 12px; }
.ex-group-head { display: flex; align-items: flex-start; gap: 12px; }
.ex-group-head > div { min-width: 0; }
.ex-group-head h2 { font-size: 19px; }
.ex-group-head .notes { margin-top: 4px; max-width: 70ch; }
.ex-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.tile {
  position: relative; width: 100%; height: 100%; min-height: 84px; text-align: left; display: grid; gap: 6px; align-content: start;
  padding: 12px 14px 12px 18px; border-radius: 12px; border: 1px solid var(--edge); background: var(--surface); color: var(--ink);
  font: inherit; cursor: pointer; box-shadow: var(--shadow-sm);
}
.tile::before { content: ''; position: absolute; left: 6px; top: 10px; bottom: 10px; width: 4px; border-radius: 4px; background: var(--c); }
.tile:hover { border-color: var(--c); }
.tile .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.tile .k { font: 700 12px var(--mono); color: var(--c-ink); }
.tile .cr { font-size: 11.5px; font-weight: 650; padding: 1px 7px; border-radius: 999px; background: var(--c); color: var(--on); white-space: nowrap; }
.tile .nm { font-weight: 650; font-size: 13.5px; line-height: 1.3; overflow-wrap: anywhere; }
.tile .marks { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.tile .mark { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: var(--ink-2); }
.tile .mark.is-passed, .tile .mark.is-available { color: color-mix(in oklab, var(--ok) 75%, var(--ink)); }
.tile .mark.is-in_progress { color: color-mix(in oklab, var(--info) 78%, var(--ink)); }
.tile .mark.is-failed { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.tile .mark.is-locked { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.tile .mark :deep(.icon) { width: 14px; height: 14px; }
.explorer-page .empty { text-align: center; display: grid; gap: 4px; }
@media (max-width: 620px) {
  .explorer-page .head-actions { width: 100%; }
  .explorer-page .head-actions .field { flex: 1 1 140px; min-width: 0; }
  .ex-tools .search { max-width: none; }
  .ex-grid { grid-template-columns: 1fr; }
}
</style>
