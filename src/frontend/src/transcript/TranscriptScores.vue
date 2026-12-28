<script setup lang="ts">
import { computed } from 'vue';
import type { DegreeAudit } from '../audit/api.js';
import { formatAverage } from '../audit/present.js';
import CountUp from '../components/CountUp.vue';
import ProgressBar from '../components/ProgressBar.vue';
import Skeleton from '../components/Skeleton.vue';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, type Term } from '../terms.js';
import type { TranscriptResult } from './api.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import TranscriptTrend from './TranscriptTrend.vue';

export interface ScoreRow {
  key: number;
  code: string;
  name: string;
  credits: string;
  result: TranscriptResult;
  grade: number | null;
  shownGrade: string;
  failed: boolean;
  colour: GroupId | null;
}
export interface ScoreTerm {
  key: string;
  term: Term;
  rows: ScoreRow[];
}

const TOP_GRADE = 10;
const TREND_MIN_TERMS = 2;
const CHIP_TONES: Partial<Record<TranscriptResult, string>> = { in_progress: 'warn', fail: 'bad' };

const props = defineProps<{ terms: readonly ScoreTerm[]; audit: DegreeAudit | null; auditLoading: boolean }>();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);

const summaries = computed(() => new Map((props.audit?.terms ?? []).map((summary) => [termKey(summary.term), summary])));
const averaged = computed(() => (props.audit?.terms ?? []).filter(({ average }) => average !== null));
const best = computed(() => {
  const top = Math.max(...averaged.value.map(({ average }) => average!));
  return averaged.value.find(({ average }) => average === top) ?? null;
});
const average = (value: number): string => formatAverage(value, locale.lang);
</script>

<template>
  <div class="scores" data-test="scores">
    <Skeleton v-if="auditLoading" shape="block" height="219px" />
    <div v-else-if="audit" :class="['top', { alone: averaged.length < TREND_MIN_TERMS }]">
      <dl class="figures">
        <div data-test="score-gpa"><dt>{{ m.gpa }}</dt><dd class="gpa"><CountUp v-if="audit.gpa.accumulatedAverage !== null" :value="audit.gpa.accumulatedAverage" :format="average" /><template v-else>–</template><small>/{{ TOP_GRADE }}</small></dd></div>
        <div data-test="score-credits"><dt>{{ m.creditsPassed }}</dt><dd><CountUp :value="audit.credits.towardTotal" /><small v-if="audit.credits.totalRequired !== null">/{{ audit.credits.totalRequired }}</small></dd></div>
        <div v-if="best" data-test="score-best"><dt>{{ m.bestTerm }}</dt><dd class="best"><span><template v-for="(word, i) in m.term(best.term.year, best.term.number).split(' ')" :key="i">{{ i ? ' ' : '' }}<span class="whole">{{ word }}</span></template></span>{{ ' ' }}<small><CountUp :value="best.average!" :format="average" /></small></dd></div>
      </dl>
      <TranscriptTrend v-if="averaged.length >= TREND_MIN_TERMS" :terms="averaged" />
    </div>

    <section v-for="{ key, term, rows } in terms" :key="key" :aria-labelledby="`scores-${key}`" data-test="score-term">
      <header>
        <h2 :id="`scores-${key}`">{{ m.term(term.year, term.number) }}</h2>
        <p v-if="summaries.has(key)" class="sums"><template v-if="summaries.get(key)!.average !== null">{{ m.gpa }} <b>{{ average(summaries.get(key)!.average!) }}</b> · </template>{{ summaries.get(key)!.credits }} {{ m.creditUnit }}</p>
      </header>
      <ul>
        <li v-for="row in rows" :key="row.key" data-test="score-row">
          <div class="course">
            <h3 :title="row.name">{{ row.name }}</h3>
            <p><span :class="['code', 'c', row.colour ? groupClass(row.colour) : 'no-group']">{{ row.code }}</span> · {{ row.credits }} {{ m.creditUnit }}</p>
          </div>
          <div v-if="row.grade !== null || row.result === 'in_progress'" class="bar" aria-hidden="true"><ProgressBar :label="row.name" :max="TOP_GRADE" :value="row.grade ?? 0" :tone="row.colour ?? 'planned'" amount="none" /></div>
          <p :class="['outcome', { failed: row.failed }]">
            <template v-if="row.shownGrade"><Icon v-if="row.failed" name="x" size="sm" /><span v-if="row.failed" class="sr-only">{{ m.results.fail }}</span><b>{{ row.shownGrade }}</b></template>
            <span v-else :class="['chip', CHIP_TONES[row.result]]">{{ m.results[row.result] }}</span>
          </p>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.scores { display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; }
.top { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 12px; }
.top.alone { grid-template-columns: minmax(0, 1fr); }
.figures { display: grid; grid-auto-rows: minmax(0, 1fr); gap: 8px; margin: 0; }
.alone .figures { grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; }
.figures > div { display: grid; align-content: center; gap: 3px; min-width: 0; padding: 10px 14px; border-radius: var(--r-sm); background: var(--surface-2); }
dt { font-size: var(--fs-xs); color: var(--ink-2); }
dd { margin: 0; font-size: var(--fs-2xl); font-weight: 700; line-height: 1.15; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
dd small { font-size: var(--fs-sm); font-weight: 500; letter-spacing: 0; color: var(--ink-3); }
.gpa { color: var(--acc-text); }
.best { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 8px; font-size: var(--fs-body); letter-spacing: 0; }
.whole { white-space: nowrap; }
section > header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 4px; }
h2 { font-size: var(--fs-body); font-weight: 600; line-height: 1.3; }
.sums { font-size: var(--fs-md); color: var(--ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.sums b { font-weight: 700; color: var(--ink); }
ul { list-style: none; margin: 0; padding: 0; border-bottom: 1px solid var(--line); }
li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(90px, 200px) 104px; align-items: center; gap: 14px; min-height: 60px; padding: 9px 4px; border-top: 1px solid var(--line); }
.course { min-width: 0; }
h3 { overflow: hidden; font-size: var(--fs-md); font-weight: 600; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.course p { font-size: var(--fs-sm); line-height: 1.4; color: var(--ink-3); }
.course .code { font-family: inherit; font-size: inherit; color: var(--ink-2); }
.course .code::before { width: 8px; height: 8px; }
.no-group { --c: var(--edge-strong); }
.outcome { grid-column: 3; display: flex; align-items: center; justify-content: flex-end; gap: 4px; font-variant-numeric: tabular-nums; }
.outcome b { font-size: var(--fs-xl); font-weight: 700; line-height: 1; }
.outcome.failed { color: var(--bad); }
@media (max-width: 880px) {
  .top { grid-template-columns: minmax(0, 1fr); }
  .figures { grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; }
  .figures > div { padding: 10px; }
  dd { font-size: var(--fs-lg); }
  .best { font-size: var(--fs-md); }
  li { grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .outcome { grid-column: 2; grid-row: 1; }
  .bar { grid-column: 1 / -1; }
}
</style>
