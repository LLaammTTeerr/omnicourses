<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { TermKind } from '../audit/api.js';
import { formatGrade } from '../audit/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, type Term } from '../terms.js';
import { colourClass, type CourseLine, type RowState, type TodoTerm } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ state: RowState; kindOf: (term: Term) => TermKind | null; plannerTo: RouteLocationRaw }>();
const emit = defineEmits<{ course: [code: string] }>();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

const MISSING = 'missing';
const FAILED = 'failed';

interface Band {
  key: string;
  label: string;
  credits: number;
  lines: TodoTerm['lines'];
}
const creditsOf = (lines: readonly CourseLine[]): number => lines.reduce((total, line) => total + line.credits, 0);
const bands = computed<Band[]>(() => {
  const { fail, cur, c, todo, unplaced, missing, done, d } = props.state;
  return [
    ...(fail.length ? [{ key: FAILED, label: m.value.failed, credits: creditsOf(fail), lines: fail }] : []),
    ...(cur.length ? [{ key: 'in-progress', label: m.value.inProgress, credits: c, lines: cur }] : []),
    ...todo.map(({ term, credits, lines }) => ({ key: termKey(term), label: m.value.termSection(term, props.kindOf(term)), credits, lines })),
    ...(unplaced ? [{ key: MISSING, label: m.value.notInPlan, credits: unplaced, lines: missing }] : []),
    ...(done.length ? [{ key: 'passed', label: m.value.passed, credits: d, lines: done }] : []),
  ];
});
const badge = computed(() => ['code', 'c', colourClass(props.state.row.colour)]);
</script>

<template>
  <div class="table-panel">
    <table class="panel-table">
      <thead>
        <tr>
          <th scope="col">{{ m.course }}</th>
          <th scope="col" class="code-cell">{{ m.code }}</th>
          <th scope="col" class="num num-cell">{{ m.creditsColumn }}</th>
          <th scope="col" class="num num-cell">{{ m.gradeColumn }}</th>
        </tr>
      </thead>
      <tbody v-for="band in bands" :key="band.key" data-test="band">
        <tr class="band">
          <th scope="rowgroup" colspan="2">
            <span class="band-head">
              <span :class="['icon-label', 'band-name', { bad: band.key === FAILED }]"><Icon v-if="band.key === FAILED" name="x" size="sm" />{{ band.label }}</span>
              <RouterLink v-if="band.key === MISSING" class="btn sm action" :to="plannerTo" data-test="add-to-plan"><Icon name="plus" size="sm" />{{ m.addToPlan }}</RouterLink>
            </span>
          </th>
          <td class="num">{{ band.credits }}</td>
          <td></td>
        </tr>
        <tr v-if="band.key === MISSING && state.options"><td colspan="4" class="options t2" data-test="options">{{ state.options }}.</td></tr>
        <template v-for="(line, n) in band.lines" :key="n">
          <tr v-if="'slot' in line"><th scope="row" colspan="2" class="t2">{{ m.slot }}</th><td class="num">{{ line.credits }}</td><td class="num">–</td></tr>
          <tr v-else class="opens" :data-test="band.key === MISSING ? 'missing-course' : undefined" @click="emit('course', line.code)">
            <th scope="row"><button type="button" class="open-course" @click.stop="emit('course', line.code)">{{ line.name }}</button><span v-if="line.retaken" class="retake small">{{ m.retake }}</span></th>
            <td class="code-cell"><span :class="badge">{{ line.code }}</span></td>
            <td class="num">{{ line.credits }}</td>
            <td class="num">{{ formatGrade(line.grade, locale.lang) }}</td>
          </tr>
        </template>
      </tbody>
    </table>
    <div class="panel-foot">
      <RouterLink class="link" :to="{ name: 'audit', hash: state.row.hash }"><span>{{ m.openInAudit }}</span><Icon name="right" size="sm" /></RouterLink>
    </div>
  </div>
</template>

<style scoped>
.band-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.band-name.bad { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.options { white-space: normal; overflow-wrap: anywhere; }
.opens { cursor: pointer; }
.open-course { padding: 0; border: 0; background: none; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.retake { margin-left: 8px; color: var(--ink-2); }
</style>
