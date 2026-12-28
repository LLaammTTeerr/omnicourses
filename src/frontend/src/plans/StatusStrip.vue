<script setup lang="ts">
import { computed } from 'vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AttachedIssues } from './board.js';
import { PLANNER_MESSAGES } from './messages.js';
import type { SaveState } from './session.js';

const props = defineProps<{
  attached: AttachedIssues | null;
  checkStatus: 'loading' | 'failed' | 'idle';
  earned: number | null;
  saveState: SaveState['status'];
}>();
const emit = defineEmits<{ retry: [] }>();
const m = useMessages(PLANNER_MESSAGES);

const report = computed(() => props.attached?.report ?? null);
const coverage = computed(() => report.value?.coverage ?? null);
const unknowns = computed(() => report.value?.issues.filter((i) => i.kind === 'unknown').length ?? 0);
const earned = computed(() => Math.min(props.earned ?? 0, coverage.value?.totalCredits ?? 0));
const planned = computed(() => (coverage.value?.totalCredits ?? 0) - earned.value);
const segments = computed<BarSegment[]>(() => [
  { key: 'earned', value: earned.value, tone: 'neutral' },
  { key: 'planned', value: planned.value, tone: 'planned' },
]);
const SAVE_LOOK = {
  saving: { icon: 'refresh', tone: '' },
  saved: { icon: 'check', tone: '' },
  failed: { icon: 'alert', tone: 'bad' },
  signed_out: { icon: 'alert', tone: 'warn' },
} as const;
const saveText = computed(() => ({ saving: m.value.saving, saved: m.value.saved, failed: m.value.notSaved, signed_out: m.value.signedOutNotSaved })[props.saveState]);
</script>

<template>
  <section class="card status-strip" :aria-label="m.statusLabel" data-test="status-strip">
    <div v-if="coverage" class="est" data-test="estimate">
      <b>{{ m.graduation[coverage.graduation] }}</b>
      <small v-if="checkStatus === 'failed'" data-test="previous-check">{{ m.previousCheck }}</small>
      <small v-else-if="coverage.graduation === 'done' && unknowns" data-test="estimate-unknown">{{ m.unknownsLeft(unknowns) }}</small>
    </div>
    <div v-else-if="checkStatus === 'loading'" class="est" aria-hidden="true" data-test="strip-placeholder"><b><span class="sk line" /></b></div>
    <div v-else-if="checkStatus === 'failed'" class="est failed" role="alert" data-test="strip-failed">
      <b>{{ m.checkFailed }}</b>
      <button class="btn sm" type="button" @click="emit('retry')">{{ m.retry }}</button>
    </div>
    <span class="chip save" :class="SAVE_LOOK[saveState].tone" role="status" data-test="save-state">
      <Icon :name="SAVE_LOOK[saveState].icon" size="sm" />{{ saveText }}
    </span>
    <div v-if="coverage" class="credits" data-test="strip-credits">
      <ProgressBar
        v-if="coverage.totalRequired"
        :label="m.creditsLabel"
        :max="coverage.totalRequired"
        :value="coverage.totalCredits"
        :segments="segments"
        size="large"
        amount="none"
      />
      <ul class="legend">
        <li v-if="earned > 0" class="earned">{{ m.earned(earned) }}</li>
        <li v-if="planned > 0" class="planned">{{ m.planned(planned) }}</li>
        <li v-if="coverage.totalRemaining" class="missing">{{ m.missing(coverage.totalRemaining) }}</li>
      </ul>
    </div>
    <div v-else-if="checkStatus === 'loading'" class="credits" aria-hidden="true" data-test="strip-placeholder">
      <span class="sk bar" />
      <p class="legend"><span class="sk line" /></p>
    </div>
  </section>
</template>

<style scoped>
.status-strip { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px 16px; align-items: center; padding: 16px; }
.est { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; }
.est b { font-size: var(--fs-lg); font-weight: 600; line-height: 1.4; }
.est small { font-size: var(--fs-sm); color: var(--ink-2); }
.est.failed { align-items: center; }
.save { justify-self: end; }
.credits { grid-column: 1 / -1; display: grid; gap: 8px; }
.legend { min-height: 1.5em; list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 16px; font-size: var(--fs-sm); line-height: 1.5; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.legend li { display: inline-flex; align-items: center; gap: 8px; }
.legend li::before { content: ''; flex: none; width: 10px; height: 10px; border-radius: 2px; background: var(--surface-3); box-shadow: inset 0 0 0 1px var(--edge-strong); }
.legend .earned::before { background: var(--ink); }
.legend .planned::before { background: var(--edge-strong); }
@media (max-width: 620px) { .status-strip { gap: 8px 12px; padding: 12px; } .credits { gap: 4px; } }
.sk.line { display: inline-block; width: 200px; max-width: 100%; height: 1em; vertical-align: middle; }
.sk.bar { display: block; height: 14px; border-radius: var(--r-pill); }
</style>
