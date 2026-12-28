<script setup lang="ts">
import { computed } from 'vue';
import { groupColour, localGroupName } from '../curriculum/present.js';
import { groupClass, groupGlyph } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { PlanGroupCoverage } from './api.js';
import type { AttachedIssues } from './board.js';
import { PLANNER_MESSAGES } from './messages.js';
import type { SaveState } from './session.js';

const props = defineProps<{
  attached: AttachedIssues | null;
  checkStatus: 'loading' | 'failed' | 'idle';
  groupCount: number;
  saveState: SaveState['status'];
}>();
const m = useMessages(PLANNER_MESSAGES);
const locale = useLocale();

const report = computed(() => props.attached?.report ?? null);
const placementViolations = computed(() => report.value?.issues.filter((i) => i.kind === 'violation' && i.term !== null).length ?? 0);
const unknowns = computed(() => report.value?.issues.filter((i) => i.kind === 'unknown').length ?? 0);
const graduation = computed(() => report.value?.coverage.graduation ?? null);
const glyphOf = (group: Pick<PlanGroupCoverage, 'name' | 'kind'>) => {
  const colour = groupColour(group);
  return { colour, glyph: groupGlyph(colour) };
};
</script>

<template>
  <section class="card status-strip" :aria-label="m.statusLabel" data-test="status-strip">
    <div v-if="report && graduation" class="est" :class="{ bad: placementViolations > 0, pending: placementViolations === 0 && graduation !== 'done' }" data-test="estimate">
      <span class="est-ic" aria-hidden="true"><Icon :name="placementViolations ? 'alert' : graduation === 'done' ? 'cap' : 'info'" /></span>
      <div>
        <small v-if="checkStatus === 'failed'" class="previous-check" data-test="previous-check">{{ m.previousCheck }}</small>
        <small>{{ placementViolations ? m.invalid(placementViolations) : unknowns ? m.noViolationUnknown(unknowns) : m.noViolation }}</small>
        <b>{{ m.graduation[graduation] }}</b>
      </div>
    </div>
    <div v-else-if="checkStatus === 'loading'" class="est placeholder" aria-hidden="true" data-test="strip-placeholder">
      <span class="est-ic" />
      <div><small><span class="bar" /></small><b><span class="bar" /></b></div>
    </div>
    <ul v-if="report" class="cov" data-test="strip-coverage">
      <li
        v-for="g in report.coverage.groups"
        :key="g.id"
        :class="[groupClass(glyphOf(g).colour), { miss: !g.met }]"
        :title="m.coverageTitle(localGroupName(g, locale.lang), g.credits, g.requiredCredits)"
        data-test="strip-group"
      >
        <span class="glyph sm" aria-hidden="true">{{ glyphOf(g).glyph }}</span>
        <span class="sr-only">{{ m.coverageTitle(localGroupName(g, locale.lang), g.credits, g.requiredCredits) }}</span>
        <span aria-hidden="true"><b class="num">{{ g.credits }}</b><template v-if="g.requiredCredits !== null">/{{ g.requiredCredits }}</template></span>
      </li>
    </ul>
    <ul v-else-if="checkStatus === 'loading'" class="cov placeholder" aria-hidden="true" data-test="strip-placeholder">
      <li v-for="n in groupCount" :key="n"><span class="glyph sm" /><span class="bar" /></li>
    </ul>
    <span
      class="chip"
      :class="{ bad: saveState === 'failed', warn: saveState === 'signed_out', ok: saveState === 'saved' }"
      role="status"
      data-test="save-state"
    >
      <Icon :name="saveState === 'failed' || saveState === 'signed_out' ? 'alert' : saveState === 'saved' ? 'check' : 'info'" size="sm" />
      {{ saveState === 'saving' ? m.saving : saveState === 'saved' ? m.saved : saveState === 'signed_out' ? m.signedOutNotSaved : m.notSaved }}
    </span>
  </section>
</template>

<style scoped>
.status-strip { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 18px; align-items: center; padding: 14px 18px; }
.status-strip .est { display: flex; gap: 12px; align-items: center; }
.status-strip .est-ic { width: 46px; height: 46px; flex: none; border-radius: var(--r); display: grid; place-items: center; background: var(--ok); color: #fff; border: 1px solid var(--edge); transition: background var(--dur-small) var(--ease-out); }
.status-strip .est.bad .est-ic { background: var(--bad); }
.status-strip .est.pending .est-ic { background: var(--surface-2); color: var(--ink-2); }
.status-strip .est b { font: 700 var(--fs-xl) var(--display); display: block; letter-spacing: -0.02em; }
.status-strip .est small { font-size: var(--fs-sm); color: var(--ink-3); }
.status-strip .est .previous-check { display: block; color: var(--ink-2); font-weight: 600; }
.status-strip .cov { list-style: none; margin: 0; padding: 0; display: flex; gap: 8px; flex-wrap: wrap; }
.status-strip .cov li {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px 4px 4px; border-radius: var(--r-sm); background: var(--surface-2);
  font-size: var(--fs-sm); font-weight: 600; font-variant-numeric: tabular-nums; cursor: default; transition: background var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.status-strip .cov li.miss { background: color-mix(in oklab, var(--bad) 14%, var(--surface)); color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.status-strip .num { font-weight: 700; }
.status-strip .placeholder .est-ic, .status-strip .placeholder .glyph, .status-strip .placeholder .bar { background: var(--surface-3); }
.status-strip .placeholder .bar { display: inline-block; vertical-align: middle; height: 0.75em; border-radius: var(--r-pill); }
.status-strip .est.placeholder small .bar { width: 10em; }
.status-strip .est.placeholder b .bar { width: 7em; }
.status-strip .cov.placeholder .bar { width: 4.5ch; }
@media (max-width: 900px) { .status-strip { grid-template-columns: 1fr; } .status-strip > .chip { justify-self: start; } }
</style>
