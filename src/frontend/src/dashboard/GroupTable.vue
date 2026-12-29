<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { CourseStatus } from '../audit/api.js';
import { codeLook, formatGrade } from '../audit/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { colourClass, type CourseLine, type RowState } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ state: RowState }>();
const emit = defineEmits<{ course: [code: string] }>();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

type StudiedStatus = Extract<CourseStatus, 'failed' | 'in_progress' | 'passed'>;
const MARK_LOOK: Record<StudiedStatus, string> = { failed: 'hollow failed', in_progress: 'tinted', passed: 'solid' };
const markOf = ({ status }: Band): string[] => ['band-mark', ...MARK_LOOK[status].split(' ')];

interface Band {
  key: string;
  status: StudiedStatus;
  label: string;
  credits: number;
  lines: CourseLine[];
}
const creditsOf = (lines: readonly CourseLine[]): number => lines.reduce((total, line) => total + line.credits, 0);
const bands = computed<Band[]>(() => {
  const { fail, cur, c, done, d } = props.state;
  return [
    ...(fail.length ? [{ key: 'failed', status: 'failed' as const, label: m.value.failed, credits: creditsOf(fail), lines: fail }] : []),
    ...(cur.length ? [{ key: 'in-progress', status: 'in_progress' as const, label: m.value.inProgress, credits: c, lines: cur }] : []),
    ...(done.length ? [{ key: 'passed', status: 'passed' as const, label: m.value.passed, credits: d, lines: done }] : []),
  ];
});
</script>

<template>
  <div class="table-panel">
    <table v-if="bands.length" class="panel-table code-under-name">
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
            <span :class="['icon-label', 'band-name', { bad: band.status === 'failed' }]"><Icon v-if="band.status === 'failed'" name="x" size="sm" />{{ band.label }}</span>
          </th>
          <td class="num">{{ band.credits }}</td>
          <td></td>
        </tr>
        <template v-for="line in band.lines" :key="line.code">
          <tr class="opens" @click="emit('course', line.code)">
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
.band-name.bad { color: var(--bad-text); }
.course { display: flex; align-items: center; gap: 16px; min-width: 0; }
@media (max-width: 620px) { .course { gap: 10px; } }
.course > span { min-width: 0; }
.course .band-mark { width: 14px; height: 14px; border-radius: var(--r-pill); }
.course .band-mark.tinted { background: repeating-linear-gradient(135deg, var(--c) 0 4px, transparent 4px 8px); box-shadow: inset 0 0 0 1px var(--c); }
.course .band-mark.failed { box-shadow: inset 0 0 0 2px var(--bad); }
.panel-foot:first-child { border-top: 0; }
.opens { cursor: pointer; }
.open-course { padding: 0; border: 0; background: none; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.retake { margin-left: 8px; color: var(--ink-2); }
@media (max-width: 620px) {
  .opens .course > .band-mark { display: none; }
}
</style>
