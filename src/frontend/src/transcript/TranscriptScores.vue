<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DegreeAudit } from '../audit/api.js';
import { AUDIT_MESSAGES } from '../audit/messages.js';
import { formatAverage, shownGroups, termTick } from '../audit/present.js';
import CountUp from '../components/CountUp.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import Skeleton from '../components/Skeleton.vue';
import { localGroupName } from '../curriculum/present.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, type Term } from '../terms.js';
import type { TranscriptResult } from './api.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import { normalizeCode } from './rows.js';
import { componentKey, sumOfPoints, type ComponentsByCourse, type SaveComponents } from './score-components.js';
import ScoreBar from './ScoreBar.vue';
import ScoreDetail from './ScoreDetail.vue';
import ScoreTip, { type TipAt, type TipContent } from './ScoreTip.vue';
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
  term: Term;
}
export interface ScoreSection {
  key: string;
  title: string;
  group: { colour: GroupId | null; credits: number } | null;
  rows: ScoreRow[];
}

const TOP_GRADE = 10;
const TREND_MIN_TERMS = 2;
const CHIP_TONES: Partial<Record<TranscriptResult, string>> = { in_progress: 'info', fail: 'bad' };

const props = defineProps<{ sections: readonly ScoreSection[]; audit: DegreeAudit | null; auditLoading: boolean; components: ComponentsByCourse | null; saveComponents: SaveComponents }>();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);
const words = useMessages(AUDIT_MESSAGES);

const summaries = computed(() => new Map((props.audit?.terms ?? []).map((summary) => [termKey(summary.term), summary])));
const averaged = computed(() => (props.audit?.terms ?? []).filter(({ average }) => average !== null));
const best = computed(() => {
  const top = Math.max(...averaged.value.map(({ average }) => average!));
  return averaged.value.find(({ average }) => average === top) ?? null;
});
const average = (value: number): string => formatAverage(value, locale.lang);

const placeByCode = computed(
  () =>
    new Map(
      (props.audit ? shownGroups(props.audit) : []).flatMap((place) => place.group.courses.filter(({ status }) => status !== 'counted_in_other_group').map(({ code }) => [normalizeCode(code), place] as const)),
    ),
);
const shownSections = computed(() =>
  props.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => {
      const place = placeByCode.value.get(row.code) ?? null;
      return { ...row, place, colour: row.colour ?? place?.colour ?? null, components: props.components && (props.components.get(componentKey(row.code, row.term)) ?? []) };
    }),
  })),
);
type ShownRow = (typeof shownSections.value)[number]['rows'][number];

const tip = ref<TipAt | null>(null);
const litTerm = ref<string | null>(null);
const open = ref<ReadonlySet<number>>(new Set());
const everOpened = ref<ReadonlySet<number>>(new Set());
function toggle({ key }: ShownRow): void {
  const next = new Set(open.value);
  if (!next.delete(key)) next.add(key);
  open.value = next;
  everOpened.value = new Set([...everOpened.value, key]);
  tip.value = null;
}

function show(content: TipContent | null, x: number, y: number): void {
  tip.value = content?.lines.length ? { ...content, x, y } : null;
}
const follow = (content: TipContent | null, { clientX, clientY }: PointerEvent): void => show(content, clientX, clientY);
function showBeside(content: TipContent | null, element: Element): void {
  const { left, bottom } = element.getBoundingClientRect();
  show(content, left, bottom);
}

const rowTip = (row: ShownRow): TipContent => ({
  title: row.name,
  colour: row.colour,
  lines: [
    { label: words.value.grade, value: row.shownGrade ? `${row.shownGrade} / ${TOP_GRADE}` : m.value.results[row.result] },
    { label: words.value.credits, value: row.credits },
    ...(row.place ? [{ label: m.value.group, value: localGroupName(row.place.group, locale.lang) }] : []),
  ],
});
function onRowFocus(row: ShownRow, event: FocusEvent): void {
  const button = event.target as HTMLElement;
  if (button.matches(':focus-visible')) showBeside(rowTip(row), button.closest('.row')!.querySelector('.score-bar') ?? button);
}

const gpaTip = computed<TipContent | null>(() => {
  if (!props.audit) return null;
  const { classification, accumulatedAverageFourPoint } = props.audit.gpa;
  return {
    title: words.value.cumulativeGpa,
    lines: [
      ...(classification ? [{ label: words.value.classification, value: words.value.classifications[classification] }] : []),
      ...(accumulatedAverageFourPoint === null ? [] : [{ label: words.value.fourPoint, value: average(accumulatedAverageFourPoint) }]),
    ],
  };
});
const creditsTip = computed<TipContent | null>(() => {
  if (!props.audit) return null;
  const { inProgressTowardTotal, remaining } = props.audit.credits;
  const shown = (credits: number): string => `${credits} ${m.value.creditUnit}`;
  return {
    title: m.value.creditsPassed,
    lines: [{ label: words.value.statuses.in_progress, value: shown(inProgressTowardTotal) }, ...(remaining === null ? [] : [{ label: m.value.creditsLeft, value: shown(remaining) }])],
  };
});
const bestTip = computed<TipContent | null>(() => {
  if (!best.value) return null;
  const { term, credits, average: termAverage } = best.value;
  return {
    title: m.value.term(term.year, term.number),
    lines: [
      { label: m.value.gpa, value: formatAverage(termAverage, locale.lang) },
      { label: words.value.credits, value: String(credits) },
    ],
  };
});
</script>

<template>
  <div class="scores" data-test="scores">
    <div v-if="auditLoading" class="card"><Skeleton shape="block" height="276px" /></div>
    <div v-else-if="audit" :class="['card', 'top', { alone: averaged.length < TREND_MIN_TERMS }]">
      <dl class="figures">
        <div class="stat-tile" data-test="score-gpa" tabindex="0" @pointermove="follow(gpaTip, $event)" @pointerleave="tip = null" @focus="showBeside(gpaTip, $event.currentTarget as Element)" @blur="tip = null" @keydown.esc="tip = null"><dt class="stat-label">{{ m.gpa }}</dt><dd class="stat-value"><CountUp v-if="audit.gpa.accumulatedAverage !== null" :value="audit.gpa.accumulatedAverage" :format="average" /><template v-else>–</template><small>/{{ TOP_GRADE }}</small></dd></div>
        <div class="stat-tile" data-test="score-credits" tabindex="0" @pointermove="follow(creditsTip, $event)" @pointerleave="tip = null" @focus="showBeside(creditsTip, $event.currentTarget as Element)" @blur="tip = null" @keydown.esc="tip = null"><dt class="stat-label">{{ m.creditsPassed }}</dt><dd class="stat-value"><CountUp :value="audit.credits.towardTotal" /><small v-if="audit.credits.totalRequired !== null">/{{ audit.credits.totalRequired }}</small></dd></div>
        <div v-if="best" class="stat-tile" data-test="score-best" tabindex="0" @pointermove="follow(bestTip, $event)" @pointerleave="tip = null" @focus="showBeside(bestTip, $event.currentTarget as Element)" @blur="tip = null" @keydown.esc="tip = null"><dt class="stat-label">{{ m.bestTerm }}</dt><dd class="stat-value">{{ termTick(best.term, locale.lang) }}{{ ' ' }}<small><CountUp :value="best.average!" :format="average" /></small></dd></div>
      </dl>
      <TranscriptTrend v-if="averaged.length >= TREND_MIN_TERMS" :terms="averaged" @point="litTerm = $event" />
    </div>

    <slot />

    <section v-for="{ key, title, group, rows } in shownSections" :key="key" :class="['card', 'flush', { lit: litTerm === key }]" :aria-labelledby="`scores-${key}`" :data-test="group ? 'score-group-section' : 'score-term'">
      <header class="card-head">
        <h2 :id="`scores-${key}`"><GroupGlyph v-if="group?.colour" :group="group.colour" size="sm" />{{ title }}</h2>
        <p v-if="group" class="meta sums">{{ group.credits }} {{ m.creditUnit }}</p>
        <p v-else-if="summaries.has(key)" class="meta sums"><template v-if="summaries.get(key)!.average !== null">{{ m.gpa }} <b>{{ average(summaries.get(key)!.average!) }}</b> · </template>{{ summaries.get(key)!.credits }} {{ m.creditUnit }}</p>
      </header>
      <ul class="card-rows lined-rows">
        <li v-for="row in rows" :key="row.key" data-test="score-row">
          <div :class="['row', { opened: open.has(row.key) }]" @click="toggle(row)">
            <div class="course">
              <h3>
                <button type="button" class="name" :aria-expanded="open.has(row.key)" :aria-controls="`score-${row.key}`" data-test="score-toggle" @focus="onRowFocus(row, $event)" @blur="tip = null" @keydown.esc="tip = null">{{ row.name }}</button>
              </h3>
              <p><span :class="['code', 'c', row.colour ? groupClass(row.colour) : 'g-none']">{{ row.code }}</span> · {{ row.credits }} {{ m.creditUnit }}<span v-if="group" data-test="score-row-term"> · {{ m.term(row.term.year, row.term.number) }}</span></p>
            </div>
            <ScoreBar class="bar" :label="row.name" :grade="row.result === 'in_progress' ? sumOfPoints(row.components ?? []) : row.grade" :studying="row.result === 'in_progress'" :colour="row.colour" @pointermove="follow(rowTip(row), $event)" @pointerleave="tip = null" />
            <p :class="['outcome', { failed: row.failed }]">
              <template v-if="row.shownGrade"><Icon v-if="row.failed" name="x" size="sm" /><span v-if="row.failed" class="sr-only">{{ m.results.fail }}</span><b>{{ row.shownGrade }}</b></template>
              <span v-else :class="['chip', CHIP_TONES[row.result]]">{{ m.results[row.result] }}</span>
            </p>
            <Icon name="down" size="sm" :class="['chevron', { up: open.has(row.key) }]" />
          </div>
          <div :id="`score-${row.key}`" :class="['collapse', { open: open.has(row.key) }]">
            <div><ScoreDetail v-if="everOpened.has(row.key)" :code="row.code" :term="row.term" :final-grade="row.shownGrade" :colour="row.colour" :place="row.place" :components="row.components" :save="saveComponents" @tip="follow" /></div>
          </div>
        </li>
      </ul>
    </section>
    <ScoreTip v-if="tip" :tip="tip" />
  </div>
</template>

<style scoped>
.scores { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.top { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 12px; }
.top.alone { grid-template-columns: minmax(0, 1fr); }
.figures { display: grid; grid-auto-rows: minmax(0, 1fr); gap: 12px; margin: 0; }
.alone .figures { grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; }
dd { margin-left: 0; }
h2 { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sums { font-variant-numeric: tabular-nums; }
.sums b { font-weight: 600; color: var(--ink); }
ul { list-style: none; margin: 0; }
.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(90px, 200px) 104px 20px; align-items: center; gap: 14px; min-height: 60px; padding: 8px var(--row-pad); border-radius: var(--r-sm); cursor: pointer; transition: background-color var(--dur-small) var(--ease-out); }
.row.opened { background: var(--surface-2); }
@media (hover: hover) { .row:hover { background: var(--surface-2); } }
.row:has(.name:focus-visible) { outline: 2px solid var(--info); outline-offset: -2px; }
.course { min-width: 0; }
h3 { font-size: var(--fs-md); line-height: 1.4; }
.name { display: block; overflow: hidden; max-width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 600; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: inherit; }
.name:focus-visible { outline: none; }
.course p { font-size: var(--fs-sm); line-height: 1.4; color: var(--ink-3); }
.course .code { font-family: inherit; font-size: inherit; }
.g-none { --c: var(--ink-3); }
.bar { padding-block: 8px; }
.outcome { grid-column: 3; display: flex; align-items: center; justify-content: flex-end; gap: 4px; font-variant-numeric: tabular-nums; }
.outcome b { font-size: var(--fs-lg); font-weight: 600; }
.outcome.failed { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.chevron { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-spring); }
.up { transform: rotate(180deg); }
section { outline: 2px solid transparent; transition: outline-color var(--dur-small) var(--ease-out); }
.lit { outline-color: var(--info); }
@media (max-width: 760px) {
  .top { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .figures, .alone .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: row; }
  .figures > :nth-child(3) { grid-column: 1 / -1; }
  .row { grid-template-columns: minmax(0, 1fr) auto 20px; gap: 4px 8px; }
  .outcome { grid-column: 2; grid-row: 1; }
  .chevron { grid-column: 3; grid-row: 1; }
  .bar { grid-column: 1 / -1; padding-block: 4px; }
}
</style>
