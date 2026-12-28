<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import LoadFailed from '../components/LoadFailed.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { SHELL_MESSAGES } from '../shell/messages.js';
import { useSearchLists } from './lists.js';
import { SEARCH_MESSAGES } from './messages.js';
import { resultGroups, type Result, type SearchScreen } from './results.js';
import SearchResult from './SearchResult.vue';
import { isSearchChord } from './shortcut.js';
import { useSearch } from './store.js';

const RECENT_KEPT = 3;
const ROW_HEIGHT = '48px';

const props = defineProps<{ screens: readonly SearchScreen[] }>();
const search = useSearch();
const route = useRoute();
const router = useRouter();
const m = useMessages(SEARCH_MESSAGES);
const shell = useMessages(SHELL_MESSAGES);
const { courses, guides, failed, retryFailed } = useSearchLists(() => search.open);

const uid = useId();
const titleId = `${uid}-title`;
const listId = `${uid}-list`;
const optionId = (result: Result) => `${uid}-${result.id}`;
const input = useTemplateRef<HTMLInputElement>('input');

const query = ref('');
const recentIds = ref<string[]>([]);
const activeId = ref<string | null>(null);

const typed = computed(() => query.value.trim() !== '');
const groups = computed(() =>
  resultGroups(
    query.value,
    {
      screens: props.screens,
      courses: courses.data.value,
      guides: guides.data.value,
      coursesLoading: courses.status.value === 'loading',
      guidesLoading: guides.status.value === 'loading',
    },
    recentIds.value,
  ),
);
const results = computed(() => groups.value.flatMap((group) => group.results));
const active = computed(() => results.value.find((result) => result.id === activeId.value) ?? results.value[0] ?? null);
const failure = computed(() => {
  if (!typed.value) return null;
  if (failed.value.courses && failed.value.guides) return m.value.bothFailed;
  if (failed.value.courses) return m.value.coursesFailed;
  return failed.value.guides ? m.value.guidesFailed : null;
});
const foundCount = computed(() => groups.value.reduce((sum, group) => sum + group.results.length + group.rest, 0));
const announcement = computed(() => (typed.value && foundCount.value > 0 ? m.value.found(foundCount.value) : ''));

watch(
  () => search.open,
  () => {
    query.value = '';
    activeId.value = null;
    pointerWas = null;
  },
);
watch(query, () => makeActive(null));
watch(() => route.fullPath, search.hide);

async function makeActive(result: Result | null): Promise<void> {
  activeId.value = result?.id ?? null;
  await nextTick();
  const row = active.value && document.getElementById(optionId(active.value));
  row?.scrollIntoView?.({ block: 'nearest' });
}

function step(by: 1 | -1): void {
  const all = results.value;
  if (!active.value) return;
  void makeActive(all[(all.indexOf(active.value) + by + all.length) % all.length]!);
}

let pointerWas: { x: number; y: number } | null = null;
function followPointer({ clientX: x, clientY: y }: PointerEvent, result: Result): void {
  const moved = pointerWas !== null && (pointerWas.x !== x || pointerWas.y !== y);
  pointerWas = { x, y };
  if (moved) activeId.value = result.id;
}

const destination = (result: Result): RouteLocationRaw => {
  if (result.kind === 'screen') return { name: result.screen.route };
  if (result.kind === 'guide') return { name: 'guide', params: { id: result.guide.id } };
  return { name: 'explorer', query: { course: result.entry.course.code } };
};

async function clearCourseAlreadyInAddress(to: RouteLocationRaw): Promise<boolean> {
  if (router.resolve(to).fullPath !== route.fullPath || route.query.course === undefined) return false;
  await router.replace({ name: 'explorer' });
  await nextTick();
  return true;
}

async function openResult(result: Result): Promise<void> {
  if (result.kind !== 'screen') recentIds.value = [result.id, ...recentIds.value.filter((id) => id !== result.id)].slice(0, RECENT_KEPT);
  const to = destination(result);
  search.hide();
  await nextTick();
  if (await clearCourseAlreadyInAddress(to)) await router.replace(to);
  else await router.push(to);
}

function onKey(event: KeyboardEvent): void {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown') step(1);
  else if (event.key === 'ArrowUp') step(-1);
  else if (event.key === 'Enter' && active.value) void openResult(active.value);
  else if (isSearchChord(event)) search.hide();
  else return;
  event.preventDefault();
}

function retry(): void {
  retryFailed();
  input.value?.focus();
}
</script>

<template>
  <ModalDialog class="search-dialog" :open="search.open" :labelledby="titleId" data-test="search-dialog" @close="search.hide()">
    <h2 :id="titleId" class="sr-only">{{ m.title }}</h2>
    <div class="search-head">
      <Icon name="search" />
      <input
        ref="input"
        class="search-input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="results.length > 0"
        :aria-controls="listId"
        :aria-activedescendant="active ? optionId(active) : undefined"
        :aria-label="m.title"
        :placeholder="m.placeholder"
        :value="query"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="go"
        autofocus
        data-test="search-input"
        @input="query = ($event.target as HTMLInputElement).value"
        @keydown="onKey"
      />
      <button class="btn ghost sm icon-only" type="button" :aria-label="shell.close" @click="search.hide()"><Icon name="x" size="sm" /></button>
    </div>
    <div class="search-results">
      <div v-if="groups.length > 0" :id="listId" class="search-list" role="listbox" :aria-label="m.title" :aria-busy="groups.some((group) => group.loading)" @pointerdown.prevent>
        <div v-for="group in groups" :key="group.id" class="search-group" role="group" :aria-labelledby="`${uid}-${group.id}`" :data-test="`search-${group.id}`">
          <div :id="`${uid}-${group.id}`" class="search-group-label">
            <span>{{ m.groups[group.id] }}</span><span v-if="group.rest > 0" data-test="search-rest">{{ m.more(group.rest) }}</span>
          </div>
          <Skeleton v-if="group.loading" shape="row" :columns="2" :height="ROW_HEIGHT" />
          <SearchResult
            v-for="result in group.results"
            :id="optionId(result)"
            :key="result.id"
            :result="result"
            :active="result === active"
            @click="openResult(result)"
            @pointermove="followPointer($event, result)"
          />
        </div>
      </div>
      <LoadFailed v-if="failure" class="search-failed" :text="failure" @retry="retry" />
      <StatusRegion class="search-nothing">{{ typed && groups.length === 0 && !failure ? m.nothing : '' }}</StatusRegion>
    </div>
    <StatusRegion class="sr-only">{{ announcement }}</StatusRegion>
  </ModalDialog>
</template>

<style scoped>
dialog.modal.search-dialog {
  width: min(620px, calc(100vw - 24px)); height: min(520px, 76dvh); margin: 12dvh auto auto; padding: 0; gap: 0; overflow: hidden;
}
dialog.modal.search-dialog[open] { grid-template-rows: auto minmax(0, 1fr); align-content: stretch; gap: 0; }
.search-head { display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 12px 0 var(--inset); border-bottom: 1px solid var(--line); }
.search-head > .icon { color: var(--ink-3); }
.search-input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: none; color: var(--ink); font-size: var(--fs-lg); }
.search-input::placeholder { color: var(--ink-3); opacity: 1; }
.search-results { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; min-height: 0; }
.search-results:has(> .search-list) { grid-template-rows: minmax(0, auto); }
.search-list { min-height: 0; padding: 4px calc(var(--inset) - var(--row-pad)) 8px; overflow-y: auto; overscroll-behavior: contain; }
.search-group-label {
  display: flex; align-items: end; justify-content: space-between; height: 32px; padding: 0 var(--row-pad) 6px;
  font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3);
}
.search-failed { margin: 8px 12px; }
.search-nothing:not(:empty) { padding: 12px; font-size: var(--fs-md); color: var(--ink-2); }
@media (max-width: 620px) {
  dialog.modal.search-dialog { margin-top: 12px; }
}
</style>
