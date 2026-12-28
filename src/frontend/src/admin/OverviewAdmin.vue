<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRouter, type RouteLocationRaw } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { eventTitle, spanIn } from '../calendar/present.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { runThenFocus } from '../focus.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CalendarEvent } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';
import { readOverview, type CohortOverview, type MissingRecords, type ProgramOverview } from './overview.js';
import { isRowClick } from './table.js';

const locale = useLocale();
const router = useRouter();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.overview);
const heading = ref<HTMLHeadingElement | null>(null);
const { data, status, reload } = useAsyncLoad('the administration overview', readOverview);
const retry = runThenFocus(reload, heading);

const RECORDS = ['prerequisites', 'terms'] as const satisfies readonly (keyof MissingRecords)[];

const cohortRoute = ({ program }: ProgramOverview, { cohort, records }: CohortOverview): RouteLocationRaw => ({
  name: 'admin-curriculum',
  query: { program: program.id, cohort: cohort.id, ...(records.state === 'read' && records.missing.firstGroupToFill ? { group: records.missing.firstGroupToFill } : {}) },
});
const calendarRoute = ({ program }: ProgramOverview): RouteLocationRaw => ({ name: 'admin-calendar', query: { program: program.id } });
const nextDate = (event: CalendarEvent) => `${spanIn(event, (iso) => formatDate(iso, locale.lang))} · ${eventTitle(event, locale.lang)}`;

function openRow(to: RouteLocationRaw, event: MouseEvent): void {
  if (isRowClick(event)) void router.push(to);
}
</script>

<template>
  <section class="admin-section" aria-labelledby="overview-title">
    <h2 id="overview-title" ref="heading" class="sr-only" tabindex="-1">{{ text.heading }}</h2>
    <LoadSwap :status="status" :failed-text="text.loadFailed" :data-test="status === 'failed' ? 'overview-failed' : undefined" @retry="retry">
      <template #skeleton><Skeleton shape="row" :count="4" :columns="5" /></template>
      <EmptyState v-if="data?.length === 0" icon="lock" :title="m.curriculum.noPrograms" data-test="no-programs" />
      <div v-else class="admin-section">
        <section v-for="item in data ?? []" :key="item.program.id" class="card flush" :aria-labelledby="`overview-${item.program.id}`" data-test="overview-program" :data-program="item.program.code">
          <div class="card-head">
            <h3 :id="`overview-${item.program.id}`" lang="vi">{{ item.program.code }} · {{ item.program.nameVi }}</h3>
          </div>
          <div class="table-wrap">
            <table class="table overview-table">
              <thead>
                <tr>
                  <th scope="col">{{ text.columns.cohort }}</th>
                  <th scope="col" class="r figure">{{ text.columns.groups }}</th>
                  <th scope="col" class="r figure">{{ text.columns.courses }}</th>
                  <th v-for="record in RECORDS" :key="record" scope="col" class="record">{{ text.columns[record] }}</th>
                  <th scope="col" class="go"><span class="sr-only">{{ m.curriculum.columns.actions }}</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in item.cohorts" :key="row.cohort.id" class="clickable" data-test="overview-cohort" :data-cohort="row.cohort.cohortYear" @click="openRow(cohortRoute(item, row), $event)">
                  <th scope="row"><RouterLink class="row-link" :to="cohortRoute(item, row)">{{ m.curriculum.cohortOption(row.cohort.cohortYear) }}</RouterLink></th>
                  <template v-if="row.records.state === 'read'">
                    <td class="r figure" :data-label="text.columns.groups">{{ row.records.missing.groups }}</td>
                    <td class="r figure" :data-label="text.columns.courses">{{ row.records.missing.courses }}</td>
                    <td v-for="record in RECORDS" :key="record" class="record" :data-label="text.columns[record]" :data-test="`overview-${record}`">
                      <span v-if="row.records.missing[record]" class="chip warn"><Icon name="alert" size="sm" />{{ text.missing(row.records.missing[record]) }}</span>
                      <span v-else-if="row.records.missing.courses" class="chip ok"><Icon name="check" size="sm" />{{ text.complete }}</span>
                    </td>
                  </template>
                  <td v-else colspan="4" class="wide">
                    <span class="chip warn"><Icon name="alert" size="sm" />{{ row.records.state === 'none' ? text.noCurriculum : text.readFailed }}</span>
                  </td>
                  <td class="go"><Icon name="chev" size="sm" /></td>
                </tr>
                <tr v-if="item.cohorts.length === 0" class="clickable" data-test="overview-no-cohorts" @click="openRow({ name: 'admin-curriculum', query: { program: item.program.id } }, $event)">
                  <th scope="row" colspan="5"><RouterLink class="row-link" :to="{ name: 'admin-curriculum', query: { program: item.program.id } }">{{ m.curriculum.noCohorts }}</RouterLink></th>
                  <td class="go"><Icon name="chev" size="sm" /></td>
                </tr>
                <tr class="clickable" data-test="overview-calendar" @click="openRow(calendarRoute(item), $event)">
                  <th scope="row"><RouterLink class="row-link" :to="calendarRoute(item)">{{ m.sectionNames.calendar }}</RouterLink></th>
                  <td colspan="2" class="blank"></td>
                  <td colspan="2" class="record next">
                    <template v-if="item.calendar.state === 'read' && item.calendar.next">{{ nextDate(item.calendar.next) }}</template>
                    <span v-else class="chip warn"><Icon name="alert" size="sm" />{{ item.calendar.state === 'failed' ? text.readFailed : text.noNextDate }}</span>
                  </td>
                  <td class="go"><Icon name="chev" size="sm" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </LoadSwap>
  </section>
</template>

<style scoped>
.overview-table { table-layout: fixed; }
.overview-table :is(th, td) { padding-inline: 8px; }
.overview-table :is(th, td):first-child { padding-left: 22px; }
.overview-table .figure { width: 88px; }
.overview-table .record { width: 168px; padding-left: 32px; }
.overview-table td.next { width: auto; overflow-wrap: anywhere; }
.overview-table .go { width: 48px; padding-right: 22px; text-align: right; color: var(--ink-3); }
.row-link { color: inherit; text-decoration: none; }
@media (max-width: 760px) {
  .overview-table, .overview-table tbody { display: block; }
  .overview-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .overview-table tr { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 24px; gap: 8px 12px; align-items: center; padding: 12px 16px; border-top: 1px solid var(--line); }
  .overview-table tr > :is(th[scope='row'], td) { width: auto; padding: 0; border: 0; text-align: left; }
  .overview-table th[scope='row'] { grid-column: 1 / 3; grid-row: 1; }
  .overview-table .go { grid-column: 3; grid-row: 1; }
  .overview-table :is(.figure, .blank) { display: none; }
  .overview-table .record { grid-column: 1; grid-row: 2; }
  .overview-table .record + .record { grid-column: 2 / -1; }
  .overview-table :is(.wide, td.next) { grid-column: 1 / -1; }
  .overview-table td[data-label]::before { content: attr(data-label); display: block; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3); }
}
</style>
