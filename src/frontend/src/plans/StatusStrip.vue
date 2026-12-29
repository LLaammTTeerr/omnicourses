<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AttachedIssues } from './board.js';
import CreditBar from './CreditBar.vue';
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
const SAVE_LOOK = {
  saving: { icon: 'refresh', tone: '' },
  saved: { icon: 'check', tone: '' },
  failed: { icon: 'alert', tone: 'bad' },
  signed_out: { icon: 'alert', tone: 'warn' },
} as const;
const ROUTINE: readonly SaveState['status'][] = ['saving', 'saved'];
const justSaved = ref(false);
watch(() => props.saveState, (now, before) => {
  justSaved.value = now === 'saved' && before === 'saving';
});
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
    <span class="save" :class="ROUTINE.includes(saveState) ? 'icon-label' : ['chip', SAVE_LOOK[saveState].tone]" role="status" data-test="save-state">
      <Icon :key="saveState" :name="SAVE_LOOK[saveState].icon" size="sm" :class="{ drawn: justSaved }" />{{ saveText }}
    </span>
    <CreditBar v-if="coverage" class="credits" :coverage="coverage" :earned="earned" data-test="strip-credits" />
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
.save.icon-label { min-height: 28px; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); }
.credits { grid-column: 1 / -1; display: grid; gap: 8px; }
.legend { min-height: 1.5em; margin: 0; font-size: var(--fs-sm); line-height: 1.5; }
@media (max-width: 620px) { .status-strip { gap: 8px 12px; padding: 12px; } .credits { gap: 4px; } .legend { min-height: 3em; } }
.sk.line { display: inline-block; width: 200px; max-width: 100%; height: 1em; vertical-align: middle; }
.sk.bar { display: block; height: var(--bar-large); border-radius: var(--r-pill); }
@media print { .save.icon-label { display: none; } }
</style>
