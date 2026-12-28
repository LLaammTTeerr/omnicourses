<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { CourseStatus, TermKind } from '../audit/api.js';
import { codeLook, formatGrade } from '../audit/present.js';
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

const MARK_LOOK: Record<CourseStatus, string> = { passed: 'solid', in_progress: 'tinted', not_taken: 'hollow', failed: 'hollow failed', counted_in_other_group: 'solid' };
const markOf = ({ key, status }: Band): string[] => ['band-mark', ...MARK_LOOK[status].split(' '), ...(status === 'not_taken' && key !== MISSING ? ['planned'] : [])];

interface Band {
  key: string;
  status: CourseStatus;
  label: string;
  credits: number;
  lines: TodoTerm['lines'];
}
const creditsOf = (lines: readonly CourseLine[]): number => lines.reduce((total, line) => total + line.credits, 0);
const bands = computed<Band[]>(() => {
  const { fail, cur, c, todo, unplaced, missing, done, d } = props.state;
  return [
    ...(fail.length ? [{ key: 'failed', status: 'failed' as const, label: m.value.failed, credits: creditsOf(fail), lines: fail }] : []),
    ...(cur.length ? [{ key: 'in-progress', status: 'in_progress' as const, label: m.value.inProgress, credits: c, lines: cur }] : []),
    ...(done.length ? [{ key: 'passed', status: 'passed' as const, label: m.value.passed, credits: d, lines: done }] : []),
    ...todo.map(({ term, credits, lines }) => ({ key: termKey(term), status: 'not_taken' as const, label: m.value.termSection(term, props.kindOf(term)), credits, lines })),
    ...(unplaced ? [{ key: MISSING, status: 'not_taken' as const, label: m.value.notInPlan, credits: unplaced, lines: missing }] : []),
  ];
});
</script>

<template>
  <div class="table-panel">
    <table class="panel-table code-under-name">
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
              <span :class="['icon-label', 'band-name', { bad: band.status === 'failed' }]"><Icon v-if="band.status === 'failed'" name="x" size="sm" />{{ band.label }}</span>
              <RouterLink v-if="band.key === MISSING" class="btn sm action" :to="plannerTo" data-test="add-to-plan"><Icon name="plus" size="sm" />{{ m.addToPlan }}</RouterLink>
            </span>
          </th>
          <td class="num">{{ band.credits }}</td>
          <td></td>
        </tr>
        <tr v-if="band.key === MISSING && state.options"><td colspan="4" class="options t2" data-test="options">{{ state.options }}.</td></tr>
        <template v-for="(line, n) in band.lines" :key="n">
          <tr v-if="'slot' in line"><th scope="row" colspan="2" class="t2"><span class="course"><i :class="markOf(band)"></i>{{ m.slot }}</span></th><td class="num">{{ line.credits }}</td><td class="num">–</td></tr>
          <tr v-else class="opens" :data-test="band.key === MISSING ? 'missing-course' : undefined" @click="emit('course', line.code)">
            <th scope="row"><span class="course"><i :class="markOf(band)"></i><span><button type="button" class="open-course" @click.stop="emit('course', line.code)">{{ line.name }}</button><span v-if="line.retaken" class="retake small">{{ m.retake }}</span></span></span></th>
            <td class="code-cell"><span :class="['code', 'c', colourClass(state.row.colour), codeLook(band.status)]">{{ line.code }}</span></td>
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
.course { display: flex; align-items: center; gap: 10px; min-width: 0; }
.course > span { min-width: 0; }
.course .band-mark { width: 14px; height: 14px; border-radius: var(--r-pill); }
.course .band-mark.tinted { background: repeating-linear-gradient(135deg, var(--c) 0 4px, transparent 4px 8px); box-shadow: inset 0 0 0 1px var(--c); }
.course .band-mark.hollow { box-shadow: inset 0 0 0 1.5px var(--edge-strong); }
.course .band-mark.planned { background: color-mix(in srgb, var(--c) 20%, var(--surface)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 42%, var(--surface)); }
.course .band-mark.failed { box-shadow: inset 0 0 0 2px var(--bad); }
.options { white-space: normal; overflow-wrap: anywhere; }
.opens { cursor: pointer; }
.open-course { padding: 0; border: 0; background: none; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.retake { margin-left: 8px; color: var(--ink-2); }
@media (max-width: 620px) {
  .opens .course > .band-mark { display: none; }
}
</style>
