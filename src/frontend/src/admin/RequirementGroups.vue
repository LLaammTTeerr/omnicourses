<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { RequirementGroup } from '../curriculum/api.js';
import { groupColour } from '../curriculum/present.js';
import { groupClass, groupGlyph } from '../groups.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CohortRef } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';

const props = defineProps<{ groups: RequirementGroup[]; openId: string | null; cohortRef: CohortRef | null; stale: boolean }>();
const emit = defineEmits<{ open: [groupId: string]; add: [from: Event]; edit: [group: RequirementGroup, from: Event]; delete: [group: RequirementGroup, from: Event] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);
const hasOpenGroup = computed(() => props.groups.some((group) => group.id === props.openId));

const colour = (group: RequirementGroup) => groupColour(group);
const glyph = (group: RequirementGroup) => groupGlyph(colour(group));
const credits = (group: RequirementGroup) =>
  group.creditsTotal !== null ? text.value.creditsTotal(group.creditsTotal) : group.creditsTotalMin !== null ? text.value.creditsMin(group.creditsTotalMin) : m.value.notRecorded;

const NOTE_SHOWN_WHOLE_MAX_LENGTH = 120;
const isLong = (notes: string) => notes.length > NOTE_SHOWN_WHOLE_MAX_LENGTH || notes.includes('\n');
const expanded = ref<ReadonlySet<string>>(new Set());
function toggleNote(groupId: string): void {
  const next = new Set(expanded.value);
  if (!next.delete(groupId)) next.add(groupId);
  expanded.value = next;
}
</script>

<template>
  <section class="card flush" aria-labelledby="groups-title">
    <div class="card-head">
      <h3 id="groups-title" data-test="groups-title">{{ text.groupsTitle(groups.length) }}</h3>
      <div class="head-acts">
        <RouterLink
          v-if="cohortRef"
          class="btn sm"
          :to="{ name: 'admin-import', query: { type: 'group_links', program: cohortRef.programId, cohort: cohortRef.curriculumId } }"
          data-test="open-import"
          >{{ text.importLink }}</RouterLink
        >
        <button id="add-group" class="btn sm" type="button" :disabled="stale" data-test="add-group" @click="emit('add', $event)"><Icon name="plus" size="sm" />{{ text.addGroup }}</button>
      </div>
    </div>
    <p class="admin-note small t3">{{ text.totalsReadOnly }}</p>
    <p v-if="groups.length === 0" class="admin-empty t2" data-test="no-groups">{{ text.noGroups }}</p>
    <div v-else class="table-wrap">
      <table class="table admin-cards admin-groups">
        <thead>
          <tr>
            <th scope="col">{{ text.columns.group }}</th>
            <th scope="col">{{ text.columns.kind }}</th>
            <th scope="col">{{ text.columns.credits }}</th>
            <th scope="col" class="r">{{ text.columns.courses }}</th>
            <th scope="col"><span class="sr-only">{{ text.columns.actions }}</span></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="group in groups" :key="group.id">
            <tr :class="[groupClass(colour(group)), { on: group.id === openId, noted: group.officialNotes }]" data-test="group-row" :data-group-id="group.id" :data-group-name="group.name">
              <th scope="row">
                <span class="group-name"><span class="glyph sm" aria-hidden="true">{{ glyph(group) }}</span>{{ group.name }}</span>
              </th>
              <td data-test="group-kind" :data-label="text.columns.kind">{{ text.kinds[group.kind] }}</td>
              <td data-test="group-credits" :data-label="text.columns.credits">{{ credits(group) }}</td>
              <td class="r" :data-label="text.columns.courses">{{ group.courses.length }}</td>
              <td class="r acts">
                <div class="row-acts">
                  <button class="btn sm" type="button" :aria-expanded="group.id === openId" :aria-controls="hasOpenGroup ? 'group-panel' : undefined" :aria-label="group.id === openId ? text.openedLabel(group.name) : text.openLabel(group.name)" data-test="group-open" @click="emit('open', group.id)">
                    {{ group.id === openId ? text.opened : text.open }}
                  </button>
                  <button class="btn sm" type="button" :disabled="stale" :aria-label="text.editGroupLabel(group.name)" data-test="group-edit" @click="emit('edit', group, $event)">
                    <Icon name="edit" size="sm" />{{ text.edit }}
                  </button>
                  <button class="btn sm" type="button" :disabled="stale" :aria-label="text.deleteGroupLabel(group.name)" data-test="group-delete" @click="emit('delete', group, $event)">
                    <Icon name="trash" size="sm" />{{ text.delete }}
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="group.officialNotes" :class="['group-note', groupClass(colour(group)), { on: group.id === openId }]" data-test="group-note-row" :data-group-id="group.id">
              <td colspan="5">
                <div class="note">
                  <span class="note-label">{{ text.columns.notes }}</span>
                  <span :id="`group-note-${group.id}`" class="note-text" :class="{ clamped: isLong(group.officialNotes) && !expanded.has(group.id) }" data-test="group-note">{{ group.officialNotes }}</span>
                  <button
                    v-if="isLong(group.officialNotes)"
                    class="link small"
                    type="button"
                    :aria-expanded="expanded.has(group.id)"
                    :aria-controls="`group-note-${group.id}`"
                    :aria-label="expanded.has(group.id) ? text.noteLessLabel(group.name) : text.noteMoreLabel(group.name)"
                    data-test="group-note-toggle"
                    @click="toggleNote(group.id)"
                  >
                    {{ expanded.has(group.id) ? text.showLess : text.showMore }}
                  </button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <slot />
  </section>
</template>

<style scoped>
.card-head .head-acts { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
.card-head .head-acts .btn { white-space: normal; }
.admin-note { padding: 0 22px 8px; }
.admin-empty { padding: 24px 22px; }
.admin-groups tr.on > * { background: var(--c-air); }
.admin-groups .group-name { display: flex; gap: 10px; align-items: center; min-width: 160px; }
.card .admin-groups tr.noted > * { border-bottom: 0; padding-bottom: 6px; }
.admin-groups tr.group-note > td { padding-top: 0; }
.admin-groups .note { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; font-size: var(--fs-sm); color: var(--ink-2); padding-left: 36px; }
.admin-groups .note-label { font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3); }
.admin-groups .note-text { flex: 1 1 320px; min-width: 0; white-space: pre-line; overflow-wrap: anywhere; }
.admin-groups .note-text.clamped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
@media (max-width: 620px) {
  .admin-note { padding: 0 16px 8px; }
}
@media (max-width: 760px) {
  .admin-groups tr.on { background: var(--c-air); }
  .admin-groups tr.noted { padding-bottom: 6px; }
  .admin-groups tr.group-note { display: block; border-top: 0; padding-top: 0; }
  .admin-groups .note { padding-left: 0; }
  .admin-groups .group-name { min-width: 0; }
}
</style>
