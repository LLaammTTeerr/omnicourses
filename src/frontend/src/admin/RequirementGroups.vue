<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import type { RequirementGroup } from '../curriculum/api.js';
import { groupColour, localGroupName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CohortRef } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';
import { isRowClick } from './table.js';

const props = defineProps<{ groups: RequirementGroup[]; openId: string | null; cohortRef: CohortRef | null; stale: boolean }>();
const emit = defineEmits<{ open: [groupId: string]; add: [from: Event] }>();
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);
const hasOpenGroup = computed(() => props.groups.some((group) => group.id === props.openId));

const nameOf = (group: RequirementGroup) => localGroupName(group, locale.lang);
const credits = (group: RequirementGroup) =>
  group.creditsTotal !== null ? text.value.creditsTotal(group.creditsTotal) : group.creditsTotalMin !== null ? text.value.creditsMin(group.creditsTotalMin) : m.value.notRecorded;

function openRow(group: RequirementGroup, event: MouseEvent): void {
  if (isRowClick(event)) emit('open', group.id);
}
</script>

<template>
  <section class="card flush" aria-labelledby="groups-title">
    <div class="card-head">
      <h3 id="groups-title" data-test="groups-title">{{ text.groupsTitle(groups.length) }}</h3>
      <div class="head-acts">
        <button id="add-group" class="btn sm action" type="button" :disabled="stale" data-test="add-group" @click="emit('add', $event)"><Icon name="plus" size="sm" />{{ text.addGroup }}</button>
      </div>
    </div>
    <EmptyState v-if="groups.length === 0" icon="book" :title="text.noGroups" data-test="no-groups" />
    <div v-else class="table-wrap">
      <table class="table admin-groups" role="table">
        <thead class="sr-only">
          <tr>
            <th scope="col">{{ text.columns.group }}</th>
            <th scope="col" class="r">{{ text.columns.credits }}</th>
            <th scope="col" class="r">{{ text.columns.courses }}</th>
            <th scope="col"><span class="sr-only">{{ text.columns.actions }}</span></th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr v-for="group in groups" role="row" :key="group.id" :class="['clickable', groupClass(groupColour(group)), { on: group.id === openId }]" data-test="group-row" :data-group-id="group.id" :data-group-name="group.name" @click="openRow(group, $event)">
            <th scope="row" role="rowheader">
              <span class="group-name"><GroupGlyph :group="groupColour(group)" size="sm" />{{ nameOf(group) }}</span>
            </th>
            <td class="fact" role="cell" data-test="group-credits">{{ credits(group) }}</td>
            <td class="fact" role="cell">{{ text.courseCount(group.courses.length) }}</td>
            <td class="last" role="cell">
              <button
                class="btn sm ghost icon-only"
                type="button"
                :aria-expanded="group.id === openId"
                :aria-controls="hasOpenGroup ? 'group-panel' : undefined"
                :aria-label="group.id === openId ? text.openedLabel(nameOf(group)) : text.openLabel(nameOf(group))"
                data-test="group-open"
                @click="emit('open', group.id)"
              >
                <Icon name="chev" size="sm" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <RouterLink
      v-if="cohortRef"
      class="link small import"
      :to="{ name: 'admin-import', query: { type: 'group_links', program: cohortRef.programId, cohort: cohortRef.curriculumId } }"
      data-test="open-import"
      >{{ text.importLink }}</RouterLink
    >
  </section>
</template>

<style scoped>
.admin-groups, .admin-groups tbody { display: block; }
.admin-groups tbody tr { display: grid; grid-template-columns: 130px minmax(0, 1fr) auto; gap: 0 8px; align-items: center; padding: 8px 8px 8px var(--inset); border-top: 1px solid var(--line); }
.table.admin-groups tbody tr > :is(th, td) { padding: 0; border: 0; background: none; }
.table.admin-groups tbody tr > th[scope='row'] { grid-column: 1 / 3; padding: 0; border: 0; font-size: var(--fs-md); white-space: normal; }
.admin-groups .group-name { overflow-wrap: anywhere; display: flex; gap: 10px; align-items: flex-start; }
.admin-groups .group-name > .glyph { margin-top: 4px; }
.admin-groups .fact { grid-row: 2; font-size: var(--fs-sm); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.admin-groups .fact:nth-child(2) { padding-left: 23px; white-space: nowrap; }
.admin-groups .fact:nth-child(3) { grid-column: 2 / -1; white-space: nowrap; }
.admin-groups .last { grid-column: 3; grid-row: 1; }
.admin-groups tr.on { background: var(--surface-3); }
@media (hover: hover) { .admin-groups tr.clickable:not(.on):hover { background: color-mix(in oklab, var(--info) 7%, var(--surface-2)); } }
.import { display: block; padding: 12px var(--inset); border-top: 1px solid var(--line); }
</style>
