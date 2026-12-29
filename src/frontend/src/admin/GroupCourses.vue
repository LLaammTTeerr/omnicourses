<script setup lang="ts">
import { computed, ref } from 'vue';
import EmptyState from '../components/EmptyState.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import { vBusy } from '../components/busy.js';
import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';
import { courseName, groupColour, localGroupName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import CourseDrawer from './CourseDrawer.vue';
import FieldErrors from './FieldErrors.vue';
import { ruleChips, type LINK_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';
import SortHeader from './SortHeader.vue';
import { isRowClick, keepSelectionInCell, useSortedTable } from './table.js';

const props = defineProps<{ group: RequirementGroup; stale: boolean; inDrawer?: boolean; linkBusy: boolean; linkProblem: ProblemView<(typeof LINK_FIELDS)[number]> | null }>();
const emit = defineEmits<{
  link: [];
  'code-input': [];
  reload: [];
  'edit-group': [group: RequirementGroup, from: Event];
  'delete-group': [group: RequirementGroup, from: Event];
  'edit-prerequisites': [course: CurriculumCourse, from: Event];
  'edit-terms': [course: CurriculumCourse, from: Event];
  'edit-terms-of': [courses: CurriculumCourse[], from: Event];
  'edit-registration': [course: CurriculumCourse, from: Event];
  'edit-options': [group: RequirementGroup, from: Event];
  unlink: [group: RequirementGroup, course: CurriculumCourse, from: Event];
}>();
const linkCode = defineModel<string>('linkCode', { required: true });
const openCode = defineModel<string | null>('openCode', { required: true });
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const prerequisiteState = (course: CurriculumCourse) => (course.prerequisites === null ? 'not-recorded' : course.prerequisites.length === 0 ? 'none' : 'recorded');
const name = computed(() => localGroupName(props.group, locale.lang));
const credits = computed(() => {
  const { creditsTotal, creditsTotalMin } = props.group;
  if (creditsTotal !== null) return text.value.creditsTotal(creditsTotal);
  return creditsTotalMin !== null ? text.value.creditsMin(creditsTotalMin) : m.value.notRecorded;
});

const { query, sortBy, ariaSort, shown } = useSortedTable({
  rows: () => props.group.courses,
  searchText: (course) => `${course.code} ${course.nameVi} ${course.nameEn ?? ''}`,
  sortValues: {
    code: (course) => course.code,
    name: (course) => courseName(course, locale.lang),
    credits: (course) => course.credits,
    prerequisites: (course) => course.prerequisites?.join(' ') ?? null,
    terms: (course) => course.offeringTerms?.join(' ') ?? null,
  },
});

const picked = ref<ReadonlySet<string>>(new Set());
const pickedCourses = computed(() => shown.value.filter((course) => picked.value.has(course.code)));
const allPicked = computed(() => shown.value.length > 0 && pickedCourses.value.length === shown.value.length);
function pick(code: string): void {
  const next = new Set(picked.value);
  if (!next.delete(code)) next.add(code);
  picked.value = next;
}
function pickAll(): void {
  picked.value = allPicked.value ? new Set() : new Set(shown.value.map((course) => course.code));
}

const missingTerms = computed(() => props.group.courses.filter((course) => course.offeringTerms === null));

const openCourse = computed(() => props.group.courses.find((course) => course.code === openCode.value) ?? null);
function openRow(course: CurriculumCourse, event: MouseEvent): void {
  if (isRowClick(event)) openCode.value = course.code;
}

const NOTE_SHOWN_WHOLE_MAX_LENGTH = 120;
const noteIsLong = computed(() => {
  const notes = props.group.officialNotes ?? '';
  return notes.length > NOTE_SHOWN_WHOLE_MAX_LENGTH || notes.includes('\n');
});
const noteExpanded = ref(false);
</script>

<template>
  <div id="group-panel" :class="['group-panel', groupClass(groupColour(group)), { card: !inDrawer, flush: !inDrawer }]" role="region" aria-labelledby="group-panel-title" data-test="group-panel" :data-group-id="group.id">
    <header class="panel-head">
      <GroupGlyph :group="groupColour(group)" size="sm" />
      <div class="panel-name">
        <h3 id="group-panel-title" :class="{ 'sr-only': inDrawer }">{{ text.coursesIn(name, group.courses.length) }}</h3>
        <p class="facts t2 small">
          <span data-test="group-kind">{{ text.kinds[group.kind] }}</span>
          <span class="icon-label" :title="text.totalsReadOnly"><Icon name="lock" size="sm" />{{ credits }}<span class="sr-only">{{ text.totalsReadOnly }}</span></span>
        </p>
      </div>
      <div class="panel-acts">
        <button class="btn sm ghost icon-only" type="button" :disabled="stale" :aria-label="text.editGroupLabel(name)" :title="text.editGroupLabel(name)" data-test="group-edit" @click="emit('edit-group', group, $event)"><Icon name="edit" size="sm" /></button>
        <button class="btn sm ghost icon-only remove" type="button" :disabled="stale" :aria-label="text.deleteGroupLabel(name)" :title="text.deleteGroupLabel(name)" data-test="group-delete" @click="emit('delete-group', group, $event)"><Icon name="trash" size="sm" /></button>
      </div>
    </header>

    <div v-if="group.officialNotes" class="note small t2">
      <p id="group-note" lang="vi" :class="{ clamped: noteIsLong && !noteExpanded }" data-test="group-note">{{ group.officialNotes }}</p>
      <button v-if="noteIsLong" class="link small" type="button" :aria-expanded="noteExpanded" aria-controls="group-note" :aria-label="noteExpanded ? text.noteLessLabel(name) : text.noteMoreLabel(name)" data-test="group-note-toggle" @click="noteExpanded = !noteExpanded">
        {{ noteExpanded ? text.showLess : text.showMore }}
      </button>
    </div>

    <div class="options" data-test="group-options" :data-state="group.options.length ? 'recorded' : 'none'">
      <span class="options-label">{{ text.optionsLabel }}</span>
      <span v-if="group.options.length === 0" class="t2">{{ text.noOptions }}</span>
      <template v-else>
        <span v-for="(codes, i) in group.options" :key="i" class="chip mono" data-test="group-option">{{ text.option(i + 1, codes) }}</span>
      </template>
      <button class="btn sm ghost icon-only" type="button" :disabled="stale" :aria-label="text.editOptionsLabel(name)" :title="text.editOptionsLabel(name)" data-test="edit-options" @click="emit('edit-options', group, $event)"><Icon name="edit" size="sm" /></button>
    </div>

    <div class="tools">
      <span v-if="group.courses.length" class="search-field search"><Icon name="search" size="sm" /><input id="course-filter" v-model="query" class="input" type="search" autocomplete="off" :aria-label="text.searchCourses" :placeholder="text.searchCourses" data-test="course-filter" /></span>
      <form class="link-form" novalidate @submit.prevent="emit('link')">
        <div class="field">
          <input
            id="link-code"
            v-model="linkCode"
            class="input mono"
            autocomplete="off"
            spellcheck="false"
            :aria-label="text.linkLabel"
            :placeholder="text.linkLabel"
            data-test="link-code"
            :aria-invalid="linkProblem?.fields.courseCode ? 'true' : undefined"
            :aria-describedby="linkProblem?.fields.courseCode ? 'link-error' : undefined"
            @input="emit('code-input')"
          />
        </div>
        <button class="btn action" type="submit" :disabled="!linkCode.trim() || stale" v-busy="linkBusy" data-test="link-submit"><Icon name="plus" size="sm" />{{ text.linkSubmit }}</button>
      </form>
    </div>
    <FieldErrors id="link-error" class="tools-msg" :problem="linkProblem && { fields: linkProblem.fields }" field="courseCode" />
    <ProblemNote class="tools-msg" :problem="linkProblem" @reload="emit('reload')" />

    <EmptyState v-if="group.courses.length === 0" icon="book" :title="text.noCourses" data-test="no-courses" />
    <template v-else>
      <div class="gap" data-test="terms-gap">
        <template v-if="pickedCourses.length">
          <span>{{ text.pickedCount(pickedCourses.length) }}</span>
          <button class="btn sm action" type="button" :disabled="stale" data-test="bulk-terms" @click="emit('edit-terms-of', pickedCourses, $event)">{{ text.setTerms }}</button>
        </template>
        <template v-else-if="missingTerms.length">
          <span class="chip warn"><Icon name="alert" size="sm" />{{ text.termsMissing(missingTerms.length, group.courses.length) }}</span>
          <button class="btn sm action" type="button" :disabled="stale" data-test="fill-terms" @click="emit('edit-terms-of', missingTerms, $event)">{{ text.fillTerms }}</button>
        </template>
      </div>
      <EmptyState v-if="shown.length === 0" icon="search" :title="text.noMatch(query.trim())" data-test="no-match">
        <button class="btn sm" type="button" @click="query = ''">{{ text.clearSearch }}</button>
      </EmptyState>
      <div v-else class="table-wrap long">
        <table class="panel-table admin-cards admin-courses" @pointerdown="keepSelectionInCell">
          <thead>
            <tr>
              <th scope="col" class="pick"><label class="check"><input type="checkbox" :checked="allPicked" :indeterminate="pickedCourses.length > 0 && !allPicked" data-test="pick-all" @change="pickAll" /><span class="sr-only">{{ text.pickAll }}</span></label></th>
              <SortHeader class="code-column" :label="text.courseColumns.code" :order="ariaSort('code')" @sort="sortBy('code')" />
              <SortHeader :label="text.courseColumns.name" :order="ariaSort('name')" @sort="sortBy('name')" />
              <SortHeader number class="credits" :label="text.courseColumns.credits" :order="ariaSort('credits')" @sort="sortBy('credits')" />
              <SortHeader class="prerequisites" :label="text.shortColumns.prerequisites" :order="ariaSort('prerequisites')" @sort="sortBy('prerequisites')" />
              <SortHeader class="terms" :label="text.shortColumns.terms" :order="ariaSort('terms')" @sort="sortBy('terms')" />
              <th scope="col" class="registration">{{ text.shortColumns.registration }}</th>
              <th scope="col" class="last"><span class="sr-only">{{ text.courseColumns.actions }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="course in shown" :key="course.code" :class="['clickable', { on: picked.has(course.code) || course.code === openCode }]" data-test="course-row" :data-course="course.code" @click="openRow(course, $event)">
              <td class="pick"><label class="check"><input type="checkbox" :checked="picked.has(course.code)" data-test="pick-course" @change="pick(course.code)" /><span class="sr-only">{{ text.pickLabel(course.code) }}</span></label></td>
              <th scope="row"><button class="code c open-course" type="button" data-test="course-open" @click="openCode = course.code">{{ course.code }}</button></th>
              <td class="name"><span class="one-line" :title="courseName(course, locale.lang)">{{ courseName(course, locale.lang) }}</span></td>
              <td class="num" :data-label="text.courseColumns.credits">{{ course.credits }}</td>
              <td data-own-selection class="rule" data-test="prerequisites" :data-state="prerequisiteState(course)" :data-label="text.courseColumns.prerequisites">
                <div class="rule-value">
                  <span v-if="course.prerequisites === null" class="gap-mark">{{ m.notRecorded }}</span>
                  <span v-else-if="course.prerequisites.length === 0" class="t3">{{ text.noPrerequisite }}</span>
                  <template v-else><span v-for="code in course.prerequisites" :key="code" class="code">{{ code }}</span></template>
                </div>
              </td>
              <td data-own-selection class="rule" data-test="offering-terms" :data-state="course.offeringTerms === null ? 'not-recorded' : 'recorded'" :data-label="text.courseColumns.terms">
                <div class="rule-value">
                  <span :class="{ 'gap-mark': course.offeringTerms === null }">{{ course.offeringTerms === null ? m.notRecorded : course.offeringTerms.map((term) => text.term(term)).join(', ') }}</span>
                </div>
              </td>
              <td data-own-selection class="rule" data-test="registration-rule" :data-state="course.registrationRule === null ? 'none' : 'recorded'" :data-label="text.courseColumns.registration">
                <div class="rule-value">
                  <span v-if="course.registrationRule === null" class="t3">{{ text.noRegistrationRule }}</span>
                  <template v-else><span v-for="word in ruleChips(course.registrationRule, text.shortRule)" :key="word" class="rule-word">{{ word }}</span></template>
                </div>
              </td>
              <td class="last">
                <button class="btn sm ghost icon-only remove" type="button" :disabled="stale" :aria-label="text.unlinkLabel(course.code)" :title="text.unlinkLabel(course.code)" data-test="unlink-course" @click="emit('unlink', group, course, $event)"><Icon name="x" size="sm" /></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <CourseDrawer :course="openCourse" :stale="stale" @close="openCode = null" @prerequisites="(course, from) => emit('edit-prerequisites', course, from)" @terms="(course, from) => emit('edit-terms', course, from)" @registration="(course, from) => emit('edit-registration', course, from)" />
  </div>
</template>

<style scoped>
.group-panel { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; min-width: 0; --pad: var(--inset); }
.group-panel:not(.card) { --pad: 0px; }
.panel-head { display: flex; align-items: center; gap: 12px; padding: 14px var(--pad) 8px; }
.panel-name { flex: 1; min-width: 0; }
.facts { display: flex; flex-wrap: wrap; gap: 2px 12px; }
.panel-acts { display: flex; gap: 4px; }
.note { display: flex; align-items: baseline; gap: 12px; padding: 0 var(--pad) 8px; }
.note p { flex: 1; min-width: 0; white-space: pre-line; overflow-wrap: anywhere; }
.note .clamped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; line-clamp: 1; overflow: hidden; }
.note .link { flex: none; }
.options { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 0 var(--pad) 12px; font-size: var(--fs-md); }
.options-label { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); }
.tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 12px var(--pad) 0; border-top: 1px solid var(--line); }
.tools .search { flex: 1 1 180px; max-width: 280px; }
.tools .link-form { flex: 0 1 auto; flex-wrap: nowrap; }
.tools .link-form .field { flex: 0 1 150px; }
.tools-msg { margin-inline: var(--pad); }
.gap { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 var(--pad) 8px; font-size: var(--fs-md); }
.table-wrap.long { border-top: 1px solid var(--line); }
.admin-courses { --cell-pad: 5px; }
.admin-courses .code-column { width: 86px; }
.admin-courses .credits { width: 44px; }
.admin-courses .prerequisites { width: 108px; }
.admin-courses .terms { width: 108px; }
.admin-courses .registration { width: 90px; }
.admin-courses thead th { white-space: normal; vertical-align: bottom; }
.admin-courses .pick { width: 46px; padding-right: 0; }
.admin-courses .last { width: 46px; padding-left: 0; text-align: right; }
.one-line { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rule-value { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.rule-word { white-space: nowrap; }
.gap-mark { white-space: nowrap; color: var(--ink-2); text-decoration: underline dotted var(--warn) 2px; text-underline-offset: 4px; }
.open-course { border: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; cursor: pointer; }
@media (hover: hover) { .open-course:hover { text-decoration: underline; } }
@media (max-width: 760px) {
  .admin-cards.admin-courses tr { grid-template-columns: auto minmax(0, 1fr) auto; padding-inline: 0; }
  .admin-cards.admin-courses td.pick { grid-column: 1; grid-row: 1; align-self: center; }
  .admin-cards.admin-courses th[scope='row'] { grid-column: 2; grid-row: 1; align-self: center; }
  .admin-cards.admin-courses td.last { grid-column: 3; grid-row: 1; }
  .admin-cards.admin-courses td.name, .admin-cards.admin-courses td[data-label] { grid-column: 1 / -1; }
  .one-line { white-space: normal; overflow-wrap: anywhere; }
  .admin-cards.admin-courses td.name { font-weight: 600; min-width: 0; }
  .admin-cards.admin-courses td[data-label]:not([data-state='not-recorded']) { display: none; }
  .tools .search { max-width: none; flex-basis: 100%; }
}
</style>
