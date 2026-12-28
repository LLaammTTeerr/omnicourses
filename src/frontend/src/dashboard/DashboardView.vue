<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { readStored, writeStored } from '../browser-storage.js';
import { fetchAcademicCalendar, type CalendarEvent } from '../calendar/api.js';
import EmptyState from '../components/EmptyState.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import Skeleton from '../components/Skeleton.vue';
import { localGroupName } from '../curriculum/present.js';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { groupClass, groupGlyph } from '../groups.js';
import { formatDate, LANGUAGES, useLocale, useMessages } from '../locale.js';
import { fetchNotifications, type Notification } from '../notifications/api.js';
import { prefersReducedMotion } from '../motion.js';
import { NOTIFICATION_MESSAGES } from '../notifications/messages.js';
import { fetchOnboarding, type Onboarding } from '../onboarding/api.js';
import { usePageTitle } from '../page-title.js';
import { fetchPlan, fetchPlanIssues, fetchPlans, type Plan, type PlanIssues } from '../plans/api.js';
import { readLastPlan } from '../plans/last-plan.js';
import Icon from '../shell/Icon.vue';
import { currentTermNow, type Term } from '../terms.js';
import { useAuth } from '../auth/store.js';
import AuditGate from '../audit/AuditGate.vue';
import type { TermKind } from '../audit/api.js';
import { blocksOf, calendarEnd, Dashboard, DONUT, scaleOf, segments, SPARK, SPARK_MIN_TERMS, sparkPoints, termShort, type CellState, type Colour, type CourseLine, type Row, type RowState, type SegmentKind } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';
import { AUDIT_MESSAGES } from '../audit/messages.js';
import { conditionAnchor, conditionLabel, useAudit } from '../audit/present.js';

const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);
const am = useMessages(AUDIT_MESSAGES);
const nm = useMessages(NOTIFICATION_MESSAGES);
const auth = useAuth();
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);

const retry = runThenFocus(reload, heading);

usePageTitle(() => am.value.dashboardTitle);

const NOTIFICATIONS_SHOWN = 10;
const CELL_STATUS: Record<CellState, 'passed' | 'failed' | 'inProgress' | 'planned'> = { done: 'passed', fail: 'failed', cur: 'inProgress', todo: 'planned' };
const UNUSUAL_CELLS = ['fail', 'cur', 'todo'] as const satisfies readonly CellState[];
const ARC_CLASS: Record<SegmentKind, string> = { d: 'solid', c: 'cur', left: 'air' };
const SPARK_MARGIN = 0.5;
const CENTER_SWAP_MS = 110;
const LEAVE_ARC_MS = 90;
const LEAVE_DOT_MS = 120;
const INTRO_MS = 700;
const COUNT_MS = 500;
const TIP_OFFSET = 16;
const TIP_EDGE = 8;
const INTRO_KEY = 'oc-dashboard-intro';
const LANGUAGE_CONDITION = 'foreign_language_standard';
const CHECKED_ELSEWHERE = /^(group|combined):|^total_credits$/;

interface Extras {
  plan: Plan | null;
  issues: PlanIssues | null;
  notifications: Notification[];
  calendar: CalendarEvent[];
  targetGraduationTerm: Onboarding['targetGraduationTerm'];
}

const extras = shallowRef<Extras | null>(null);

const settled = async <T,>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p;
  } catch {
    return null;
  }
};

async function loadPlan(): Promise<{ plan: Plan | null; issues: PlanIssues | null }> {
  const list = await settled(fetchPlans());
  const plans = list?.plans ?? [];
  const last = readLastPlan();
  const chosen = plans.find((p) => p.id === last) ?? [...plans].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!chosen) return { plan: null, issues: null };
  const [plan, issues] = await Promise.all([settled(fetchPlan(chosen.id)), settled(fetchPlanIssues(chosen.id))]);
  return { plan, issues };
}

async function loadExtras(): Promise<void> {
  const [planned, notifications, calendar, onboarding] = await Promise.all([
    loadPlan(),
    settled(fetchNotifications(NOTIFICATIONS_SHOWN)),
    settled(fetchAcademicCalendar()),
    settled(fetchOnboarding()),
  ]);
  extras.value = {
    ...planned,
    notifications: notifications?.notifications ?? [],
    calendar: calendar?.events ?? [],
    targetGraduationTerm: onboarding?.targetGraduationTerm ?? null,
  };
}

const dash = computed(() =>
  audit.value
    ? new Dashboard({ audit: audit.value, plan: extras.value?.plan ?? null, today: currentTermNow() })
    : null,
);

const sel = ref(0);
const view = ref(0);
watch(
  () => dash.value?.nowIndex,
  (now) => {
    if (now === undefined) return;
    sel.value = now;
    view.value = now;
  },
  { immediate: true },
);

const lang = computed(() => locale.lang);
const kindOf = (term: Term): TermKind | null => dash.value?.kindOf(term) ?? null;
const short = (term: Term): string => termShort(term, kindOf(term), locale.lang);
const termLabel = (term: Term, now: boolean): string => short(term) + (now ? m.value.now : '');
const snap = computed(() => dash.value?.snapshot(Math.min(view.value, dash.value.nowIndex), lang.value) ?? null);
const segs = computed(() => (snap.value ? segments(snap.value.rows, audit.value?.credits.totalRequired ?? null) : []));
const strip = computed(() => dash.value?.strip(lang.value) ?? []);
const blocks = computed(() => blocksOf(snap.value?.rows ?? []));
const rowName = (row: Row): string => (row.kind === 'together' ? m.value.together : localGroupName(row, locale.lang));
const namesByColour = computed(() => new Map<Colour, string>((dash.value?.rows ?? []).filter((row) => row.kind === 'group').reverse().map((row) => [row.colour, localGroupName(row, locale.lang)])));
const barOf = (state: RowState): BarSegment[] => [
  { key: 'passed', value: state.d, tone: state.row.colour },
  { key: 'in-progress', value: state.c, tone: 'planned' },
];
const creditsOf = (lines: readonly CourseLine[]): number => lines.reduce((total, line) => total + line.credits, 0);
const hasTranscript = computed(() => (audit.value?.terms.length ?? 0) > 0);
const cells = computed(() => strip.value.flatMap((term) => term.cells));
const unusualCells = computed(() => UNUSUAL_CELLS.filter((state) => cells.value.some((cell) => cell.state === state)));
const hasOutsideCells = computed(() => cells.value.some((cell) => cell.colour === 'none'));
const termCredits = computed(() => (snap.value?.live ? (audit.value?.credits.inProgressTowardTotal ?? 0) : (snap.value?.summary?.credits ?? 0)));
const history = computed(() => dash.value?.history ?? []);
const nowIndex = computed(() => dash.value?.nowIndex ?? 0);

const fixed = (digits: number) => new Intl.NumberFormat(LANGUAGES[locale.lang].tag, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const score = (v: number) => fixed(2).format(v);
const grade = (v: number) => fixed(1).format(v);

const plannerTo = computed(() => (extras.value?.plan ? { name: 'plan', params: { id: extras.value.plan.id } } : { name: 'plans' }));
const auditTo = (hash: string | null) => ({ name: 'audit', ...(hash && { hash }) });

const intro = ref(false);
const k = ref(1);
const count = (v: number) => Math.round(v * k.value);
const countScore = (v: number) => score(v * k.value);

const focus = ref<string | null>(null);
const centerKey = ref<string | null>(null);
const swapping = ref(false);
let swapTimer: ReturnType<typeof setTimeout> | undefined;
watch(focus, (key) => {
  if (centerKey.value === key && !swapping.value) return;
  swapping.value = true;
  clearTimeout(swapTimer);
  swapTimer = setTimeout(() => {
    centerKey.value = key;
    swapping.value = false;
  }, CENTER_SWAP_MS);
});
const centerRow = computed(() => snap.value?.rows.find((r) => r.row.key === centerKey.value) ?? null);

const tip = ref({ show: false, x: 0, y: 0 });
const tipEl = ref<HTMLElement | null>(null);
const tipRow = computed(() => snap.value?.rows.find((r) => r.row.key === focus.value) ?? null);
let leaveTimer: ReturnType<typeof setTimeout> | undefined;
let shownArc: string | null = null;

function clearArc(): void {
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    shownArc = null;
    tip.value.show = false;
    focus.value = null;
  }, LEAVE_ARC_MS);
}

function placeTip(e: PointerEvent): void {
  const w = tipEl.value?.offsetWidth ?? 0;
  const h = tipEl.value?.offsetHeight ?? 0;
  let x = e.clientX + TIP_OFFSET;
  let y = e.clientY + TIP_OFFSET;
  if (x + w > innerWidth - TIP_EDGE) x = e.clientX - w - TIP_OFFSET;
  if (y + h > innerHeight - TIP_EDGE) y = e.clientY - h - TIP_OFFSET;
  tip.value = { show: true, x, y };
}

function onDonutMove(e: PointerEvent): void {
  const arc = (e.target as Element).closest<SVGGElement>('.arc');
  if (!arc) {
    if (shownArc) clearArc();
    return;
  }
  clearTimeout(leaveTimer);
  if (shownArc !== arc.dataset.g) {
    shownArc = arc.dataset.g ?? null;
    focus.value = shownArc;
  }
  placeTip(e);
}

function onGroupsOver(e: MouseEvent): void {
  const g = (e.target as Element).closest<HTMLElement>('.db-g');
  if (g && g.dataset.g !== shownArc) {
    shownArc = g.dataset.g ?? null;
    focus.value = shownArc;
  }
}

function onGroupsLeave(): void {
  shownArc = null;
  focus.value = null;
}

const open = ref(new Set<string>());
function onToggle(key: string, e: Event): void {
  const next = new Set(open.value);
  if ((e.target as HTMLDetailsElement).open) next.add(key);
  else next.delete(key);
  open.value = next;
}

function show(i: number): void {
  view.value = i;
}

function backToNow(): void {
  pick(nowIndex.value);
  void focusOnceRendered(pickerButton);
}

function pick(i: number): void {
  sel.value = Math.max(0, Math.min(nowIndex.value, i));
  view.value = sel.value;
}

let back: ReturnType<typeof setTimeout> | undefined;
function onPreviewOver(e: MouseEvent): void {
  const a = (e.target as Element).closest<HTMLElement | SVGElement>('[data-hi]');
  clearTimeout(back);
  if (a) show(Number(a.dataset.hi));
  else back = setTimeout(() => show(sel.value), LEAVE_DOT_MS);
}

function onPreviewLeave(): void {
  clearTimeout(back);
  back = setTimeout(() => show(sel.value), LEAVE_DOT_MS);
}

function onPreviewClick(e: MouseEvent): void {
  const a = (e.target as Element).closest<HTMLElement | SVGElement>('[data-hi]');
  if (!a) return;
  e.preventDefault();
  pick(Number(a.dataset.hi));
}

const pickerOpen = ref(false);
const picker = ref<HTMLElement | null>(null);
const pickerButton = ref<HTMLButtonElement | null>(null);
const pickerItems = computed(() =>
  [...history.value.map((h, i) => ({ i, h })), { i: nowIndex.value, h: null }].reverse(),
);

async function setPicker(on: boolean): Promise<void> {
  pickerOpen.value = on;
  if (!on) return;
  await nextTick();
  picker.value?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
}

function choose(i: number): void {
  void setPicker(false);
  pick(i);
  pickerButton.value?.focus();
}

function onPickerKey(e: KeyboardEvent): void {
  const list = [...(picker.value?.querySelectorAll<HTMLButtonElement>('[data-pick]') ?? [])];
  const at = list.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    e.stopPropagation();
    const next = list[Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    next?.focus();
    if (next) show(Number(next.dataset.pick));
  }
  if (e.key === 'Escape') {
    e.stopPropagation();
    void setPicker(false);
    show(sel.value);
    pickerButton.value?.focus();
  }
}

function onDocumentClick(e: MouseEvent): void {
  if (pickerOpen.value && !(e.target as Element).closest('.db-tpick-wrap')) {
    void setPicker(false);
    show(sel.value);
  }
}

function onScrubberKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || pickerOpen.value) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  pick(sel.value + (e.key === 'ArrowLeft' ? -1 : 1));
  if (sel.value === 0 || sel.value === nowIndex.value) pickerButton.value?.focus();
}

const hi = computed(() => (snap.value?.live ? nowIndex.value - 1 : view.value));
const cumValues = computed(() => history.value.map((h) => h.cumulativeAccumulatedAverage));
const gpaNow = computed(() => (snap.value?.live ? audit.value?.gpa.accumulatedAverage : snap.value?.summary?.cumulativeAccumulatedAverage) ?? null);
const delta = computed(() => dash.value?.gpaChange(hi.value) ?? null);
const changeTone = (change: number) => (change === 0 ? undefined : change > 0 ? 'ok' : 'bad');
const spark = computed(() => {
  const plotted = cumValues.value.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  if (plotted.length < SPARK_MIN_TERMS) return null;
  const [lo, hiV] = scaleOf(plotted.map((p) => p.v), SPARK_MARGIN);
  const pts = sparkPoints(plotted.map((p) => p.v), lo, hiV).map((pt, n) => ({ ...pt, i: plotted[n]!.i }));
  return { pts, line: pts.map((p) => `${p.x},${p.y}`).join(' ') };
});

const target = computed(() => extras.value?.targetGraduationTerm ?? null);
const targetEnd = computed(() => (target.value && extras.value ? calendarEnd(extras.value.calendar, target.value) : null));
const remaining = computed(() => (snap.value ? dash.value?.standingAt(snap.value.index).remaining ?? null : null));

interface AttentionItem {
  tone?: 'bad' | 'warn';
  mark?: string;
  count?: boolean;
  title: string;
  to: object;
}

const attention = computed<AttentionItem[]>(() => {
  const a = audit.value;
  const now = dash.value;
  if (!a || !now) return [];
  const items: AttentionItem[] = [];
  const failed = now.snapshot(now.nowIndex, locale.lang).rows.filter((x) => x.row.kind === 'group').flatMap((x) => x.fail);
  for (const c of failed) items.push({ tone: 'bad', ...(c.grade !== null && { mark: grade(c.grade) }), title: m.value.failedCourse(c.name), to: plannerTo.value });
  const violations = extras.value?.issues?.issues.filter((i) => i.kind === 'violation').length ?? 0;
  if (violations) items.push({ tone: 'bad', mark: String(violations), count: true, title: m.value.fixPlan, to: plannerTo.value });
  const language = [...a.graduation.unmet, ...a.graduation.notChecked].find((c) => c.id === LANGUAGE_CONDITION);
  if (language) items.push({ title: language.status === 'not_met' ? m.value.noLanguageCertificate : m.value.checkLanguage, to: auditTo(conditionAnchor(language)) });
  for (const c of a.graduation.unmet.filter((c) => c.id !== LANGUAGE_CONDITION && !CHECKED_ELSEWHERE.test(c.id))) {
    items.push({ title: conditionLabel(a, c, am.value, locale.lang), to: auditTo(conditionAnchor(c)) });
  }
  const slots = now.slotCredits();
  if (slots) items.push({ tone: 'warn', mark: m.value.cr(slots), title: m.value.chooseElectives, to: plannerTo.value });
  for (const n of extras.value?.notifications ?? []) {
    if (n.readAt || n.links.length === 0) continue;
    const link = n.links[0]!;
    const to = link === 'planner' ? plannerTo.value : { name: link === 'calendar' ? 'calendar' : 'audit' };
    const kind = nm.value.kinds[n.kind];
    items.push({ title: n.event ? `${kind} · ${formatDate(n.event.startsOn, locale.lang)}` : kind, to });
  }
  return items;
});

const termStrip = ref<HTMLElement | null>(null);
watch([termStrip, () => strip.value.length], async ([box]) => {
  await nextTick();
  const now = box?.querySelector<HTMLElement>('.now');
  if (box && now) box.scrollLeft = now.offsetLeft - box.offsetLeft - (box.clientWidth - now.offsetWidth) / 2;
}, { flush: 'post' });

function playIntro(): void {
  if (!hasTranscript.value || prefersReducedMotion()) return;
  if (readStored(INTRO_KEY, 'sessionStorage')) return;
  writeStored(INTRO_KEY, '1', 'sessionStorage');
  intro.value = true;
  setTimeout(() => (intro.value = false), INTRO_MS);
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  const t0 = performance.now();
  k.value = 0;
  const step = (now: number) => {
    k.value = ease(Math.min(1, (now - t0) / COUNT_MS));
    if (k.value < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const ready = computed(() => dash.value !== null && extras.value !== null);
watch(ready, (on) => {
  if (!on) return;
  void nextTick(playIntro);
});

onMounted(() => {
  void loadExtras();
  document.addEventListener('click', onDocumentClick);
});

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick);
  clearTimeout(swapTimer);
  clearTimeout(leaveTimer);
  clearTimeout(back);
});
</script>

<template>
  <div :class="['page', 'dashboard-page', { 'db-past': snap && !snap.live, 'db-intro': intro }]">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ am.dashboardTitle }}</h1>
        <p v-if="auth.user" class="db-who" data-test="who">
          <template v-for="(part, i) in [auth.user?.displayName, auth.user?.className, auth.user?.studentId].filter(Boolean)" :key="i">
            <span v-if="i" class="sep" aria-hidden="true">·</span><span>{{ part }}</span>
          </template>
        </p>
      </div>
      <div v-if="dash && snap && hasTranscript" class="db-scrub-wrap">
        <button v-if="sel !== nowIndex" class="btn sm ghost" type="button" data-test="back-to-now" @click="backToNow"><Icon name="undo" />{{ m.backToNow }}</button>
        <div class="db-scrub" role="group" :aria-label="m.viewTerm" @keydown="onScrubberKey">
          <span class="sr-only" role="status">{{ termLabel(snap.term, snap.live) }}</span>
          <button type="button" :aria-label="m.previousTerm" :disabled="sel === 0" data-test="previous-term" @click="pick(sel - 1)"><Icon name="left" /></button>
          <span class="db-tpick-wrap">
            <button
              ref="pickerButton"
              type="button"
              class="lb"
              aria-haspopup="listbox"
              :aria-expanded="pickerOpen"
              aria-controls="db-tpick"
              data-test="term-label"
              @click="setPicker(!pickerOpen)"
            >
              {{ termLabel(snap.term, snap.live) }}<small v-if="view !== sel">{{ m.preview }}</small>
            </button>
            <span
              id="db-tpick"
              ref="picker"
              :class="['db-tpick', { open: pickerOpen }]"
              role="listbox"
              :aria-label="m.chooseTerm"
              @click="(e) => { const b = (e.target as Element).closest<HTMLElement>('[data-pick]'); if (b) choose(Number(b.dataset.pick)); }"
              @mouseover="(e) => { const b = (e.target as Element).closest<HTMLElement>('[data-pick]'); if (b) show(Number(b.dataset.pick)); }"
              @mouseleave="show(sel)"
              @keydown="onPickerKey"
            >
              <template v-if="pickerOpen">
                <button v-for="{ i, h } in pickerItems" :key="i" type="button" role="option" :data-pick="i" :aria-selected="i === sel">
                  <b>{{ short(dash.termAt(i)) }}</b>
                  <template v-if="h">
                    <span>{{ h.average !== null ? m.gpaOf(score(h.average)) : '—' }}</span>
                    <span>{{ m.cr(h.passedCredits) }}</span>
                  </template>
                  <span v-else class="db-now">{{ m.current }}</span>
                </button>
              </template>
            </span>
          </span>
          <button type="button" :aria-label="m.nextTerm" :disabled="sel === nowIndex" data-test="next-term" @click="pick(sel + 1)"><Icon name="right" /></button>
        </div>
      </div>
      <div v-else-if="status === 'loading'" class="db-scrub-wrap waiting" aria-hidden="true"><Skeleton shape="block" height="42px" /></div>
    </header>

    <AuditGate :status="status" :data="data" transcript-first @retry="retry">
      <template #skeleton>
        <div class="db-loading">
          <div class="card db-top">
            <Skeleton shape="circle" width="184px" />
            <div class="db-stats"><Skeleton v-for="n in 3" :key="n" shape="block" height="84px" /></div>
          </div>
          <div class="db-main">
            <div class="card flush"><Skeleton shape="row" :count="7" /></div>
            <div class="card flush"><Skeleton shape="row" :count="4" :columns="2" /></div>
          </div>
        </div>
      </template>
      <template #default="{ audit: a }">
        <template v-if="dash && snap">
          <section class="card db-top" :aria-label="m.progress">
            <div :class="['db-donut', { focus: focus !== null }]" data-test="donut" @pointermove="onDonutMove" @pointerleave="clearArc">
              <svg
                viewBox="0 0 200 200"
                role="img"
                :aria-label="m.donutLabel(snap.passed, a.credits.totalRequired, snap.rows.filter((x) => x.row.kind === 'group').map((x) => m.donutPart(localGroupName(x.row, locale.lang), x.d, x.row.required)).join(', '))"
              >
                <mask id="db-sweep"><circle class="sweep" cx="100" cy="100" :r="DONUT.sweepRadius" pathLength="100" transform="rotate(-90 100 100)" /></mask>
                <g mask="url(#db-sweep)">
                  <template v-for="(s, i) in segs" :key="i">
                    <g v-if="s.state" :class="['arc', groupClass(s.state.row.colour), { on: focus === s.state.row.key }]" :data-g="s.state.row.key">
                      <path :class="ARC_CLASS[s.kind]" :d="s.path" />
                      <path class="hit" :d="s.hit" aria-hidden="true" @click="$router.push(auditTo(s.state.row.hash))" />
                    </g>
                    <path v-else class="rest" :d="s.path" />
                  </template>
                </g>
              </svg>
              <div :class="['db-center', { swap: swapping }]">
                <template v-if="centerRow">
                  <small>{{ rowName(centerRow.row) }}</small><b>{{ count(centerRow.d) }}</b><span>{{ centerRow.row.required === null ? m.creditUnit : m.ofCredits(centerRow.row.required) }}</span>
                </template>
                <template v-else>
                  <b data-test="credits-toward-total">{{ count(snap.passed) }}</b><span>{{ m.ofCredits(a.credits.totalRequired) }}</span>
                </template>
              </div>
            </div>
            <div class="db-stats" data-test="stats" @mouseover="onPreviewOver" @mouseleave="onPreviewLeave" @click="onPreviewClick">
              <div class="db-stat wide">
                <div>
                  <div class="k">{{ m.cumulativeGpa }}</div>
                  <div class="v" data-test="gpa-accumulated-average">{{ gpaNow === null ? '—' : countScore(gpaNow) }}<small>/10</small></div>
                </div>
                <div v-if="delta || spark" class="end">
                  <span v-if="delta" :class="['chip', changeTone(delta.change)]" :title="m.comparedWith(short(delta.since))" data-test="gpa-change">
                    {{ delta.change >= 0 ? '▲ ' : '▼ ' }}{{ score(Math.abs(delta.change)) }}
                  </span>
                  <svg
                    v-if="spark"
                    class="db-spark"
                    :width="SPARK.width + 2 * SPARK.bleed"
                    :height="SPARK.height"
                    :viewBox="`-${SPARK.bleed} 0 ${SPARK.width + 2 * SPARK.bleed} ${SPARK.height}`"
                    aria-hidden="true"
                  >
                    <polyline :points="spark.line" />
                    <g v-for="p in spark.pts" :key="p.i" :data-hi="p.i" :class="{ on: p.i === hi }">
                      <circle class="hit" :cx="p.x" :cy="p.y" :r="SPARK.hit" />
                      <circle class="dot" :cx="p.x" :cy="p.y" :r="p.i === hi ? SPARK.dotOn : SPARK.dot" />
                    </g>
                  </svg>
                </div>
              </div>
              <div class="db-stat">
                <div>
                  <div class="k">{{ m.leftToGraduate }}</div>
                  <div class="v"><span data-test="credits-remaining">{{ remaining === null ? '—' : count(remaining) }}</span><small v-if="remaining !== null">{{ m.creditUnit }}</small></div>
                </div>
                <span v-if="termCredits > 0" class="end small t3" data-test="credits-in-progress">{{ snap.live ? m.inProgressCredits(termCredits) : m.inTermCredits(termCredits) }}</span>
              </div>
              <div v-if="snap.live && target" class="db-stat" :title="m.termSection(target, kindOf(target))" data-test="target-graduation">
                <div>
                  <div class="k">{{ m.targetGraduation }}</div>
                  <div class="v">{{ m.targetTerm(target, kindOf(target)) }}</div>
                </div>
                <span v-if="targetEnd" class="end small t3">{{ targetEnd }}</span>
              </div>
              <div v-else-if="!snap.live" class="db-stat" data-test="term-gpa">
                <div>
                  <div class="k">{{ m.termGpa }}</div>
                  <div class="v">{{ snap.summary?.average == null ? '—' : countScore(snap.summary.average) }}<small>/10</small></div>
                </div>
              </div>
            </div>
          </section>

          <div class="db-main">
            <div class="db-aside">
              <section v-if="!snap.live || attention.length" class="card flush" aria-labelledby="db-attn-title" data-test="attention">
                <div class="card-head"><h2 id="db-attn-title">{{ snap.live ? m.attention : m.termSummary }}</h2></div>
                <div v-if="snap.live" class="db-attn">
                  <RouterLink v-for="(item, i) in attention" :key="i" :to="item.to">
                    <span class="copy"><b>{{ item.title }}</b></span>
                    <span v-if="item.mark" :class="['chip', item.tone, { tl: item.count }]"><span>{{ item.mark }}</span></span>
                    <Icon name="chev" size="sm" class="chev" />
                  </RouterLink>
                </div>
                <div v-else class="db-past-sum">
                  <dl class="db-sum">
                    <dt>{{ m.cumulativeGpa }}</dt><dd data-test="term-cumulative">{{ snap.summary?.cumulativeAccumulatedAverage == null ? '—' : score(snap.summary.cumulativeAccumulatedAverage) }}<span v-if="snap.summary?.cumulativeClassification" class="t3"> · {{ am.classifications[snap.summary.cumulativeClassification] }}</span></dd>
                    <dt>{{ m.yearLevel }}</dt><dd data-test="term-year-level">{{ snap.summary ? m.yearNumber(snap.summary.cumulativeYearLevel) : '—' }}</dd>
                  </dl>
                  <button class="btn sm" type="button" @click="backToNow"><Icon name="undo" size="sm" />{{ m.backToNow }}</button>
                </div>
              </section>
              <section class="card flush" aria-labelledby="db-term-title" data-test="term-card">
                <div class="card-head">
                  <h2 id="db-term-title">{{ m.termSection(snap.term, kindOf(snap.term)) }}</h2>
                  <span v-if="!snap.live || termCredits > 0" class="meta">{{ snap.live ? m.inProgressCredits(termCredits) : m.termMeta(snap.summary?.average == null ? '—' : score(snap.summary.average), termCredits) }}</span>
                </div>
                <div v-if="snap.courses.length" class="db-cur">
                  <RouterLink v-for="(c, i) in snap.courses" :key="`${c.code}-${i}`" class="row" :to="auditTo(c.rowHash)">
                    <span>{{ c.name }}</span><span class="cd">{{ c.code }}</span>
                    <span v-if="!snap.live || !c.inProgress" :class="['gr', { chip: c.failed, bad: c.failed }]">{{ c.grade === null ? '—' : grade(c.grade) }}</span>
                  </RouterLink>
                </div>
                <EmptyState v-else icon="calendar" :title="m.noCoursesThisTerm">
                  <RouterLink v-if="snap.live" class="btn sm" :to="plannerTo">{{ m.planThisTerm }}</RouterLink>
                </EmptyState>
              </section>
            </div>

            <section class="card flush db-groups-card" aria-labelledby="db-g-title">
              <div class="card-head">
                <h2 id="db-g-title">{{ m.groupsTitle }}</h2>
                <div v-if="snap.rows.some((x) => x.c > 0)" class="db-legend">
                  <span><i></i>{{ m.passed }}</span><span><i class="cur"></i>{{ m.inProgress }}</span><span><i class="left"></i>{{ m.left }}</span>
                </div>
              </div>
              <div class="db-groups" @mouseover="onGroupsOver" @mouseleave="onGroupsLeave">
                <div v-for="block in blocks" :key="block[0]!.row.block" :class="{ 'db-block': block.length > 1 }">
                  <template v-for="x in block" :key="x.row.key">
                    <div v-if="x.row.kind === 'together'" :class="['db-together', groupClass(x.row.colour), { on: focus === x.row.key }]" :data-g="x.row.key" data-test="together" :data-group="x.row.key">
                      <span class="nm">{{ m.together }}</span>
                      <ProgressBar class="bar" :label="m.together" :max="x.row.required!" :value="x.d" :segments="barOf(x)" :value-text="m.barLabel(x.d, x.c, x.left, x.row.required!)" amount="none" />
                      <span class="cnt" data-test="group-credits"><b>{{ count(x.d) }}</b>/{{ x.row.required }}</span>
                    </div>
                    <details
                      v-else
                      :class="['db-g', groupClass(x.row.colour), { on: focus === x.row.key }]"
                      :data-g="x.row.key"
                      :open="open.has(x.row.key)"
                      data-test="group"
                      :data-group="x.row.key"
                      @toggle="onToggle(x.row.key, $event)"
                    >
                      <summary>
                        <span class="glyph sm" aria-hidden="true">{{ groupGlyph(x.row.colour) }}</span>
                        <span class="nm">{{ localGroupName(x.row, locale.lang) }}</span>
                        <ProgressBar
                          v-if="x.row.required !== null"
                          class="bar"
                          :label="localGroupName(x.row, locale.lang)"
                          :max="x.row.required"
                          :value="x.d"
                          :segments="barOf(x)"
                          :value-text="m.barLabel(x.d, x.c, x.left, x.row.required)"
                          amount="none"
                        />
                        <span class="cnt" data-test="group-credits"><b>{{ count(x.d) }}</b>{{ x.row.required === null ? ` ${m.creditUnit}` : `/${x.row.required}` }}</span>
                        <Icon name="down" size="sm" class="chev" />
                      </summary>
                      <div class="db-spoil">
                        <div v-if="x.fail.length" class="db-sec">
                          <h3><span>{{ m.failed }}</span><span>{{ m.credits(creditsOf(x.fail)) }}</span></h3>
                          <div v-for="c in x.fail" :key="c.code" class="db-item">
                            <span class="n">{{ c.name }}</span><span class="cd">{{ c.code }}</span><span class="v"><span class="chip bad">{{ c.grade === null ? '—' : grade(c.grade) }}</span></span>
                          </div>
                        </div>
                        <div v-if="x.cur.length" class="db-sec">
                          <h3><span>{{ m.inProgress }}</span><span>{{ m.credits(x.c) }}</span></h3>
                          <div v-for="c in x.cur" :key="c.code" class="db-item">
                            <span class="n">{{ c.name }}<span v-if="c.retaken" class="chip bad">{{ m.retake }}</span></span><span class="cd">{{ c.code }}</span><span class="v">{{ m.cr(c.credits) }}</span>
                          </div>
                        </div>
                        <div v-for="t in x.todo" :key="`${t.term.year}-${t.term.number}`" class="db-sec">
                          <h3><span>{{ m.termSection(t.term, kindOf(t.term)) }}</span><span>{{ m.credits(t.credits) }}</span></h3>
                          <template v-for="(c, n) in t.lines" :key="n">
                            <div v-if="'slot' in c" class="db-item"><span class="n t3">{{ m.slot }}</span><span class="cd"></span><span class="v">{{ m.cr(c.credits) }}</span></div>
                            <div v-else class="db-item">
                              <span class="n">{{ c.name }}<span v-if="c.retaken" class="chip bad">{{ m.retake }}</span></span><span class="cd">{{ c.code }}</span><span class="v">{{ m.cr(c.credits) }}</span>
                            </div>
                          </template>
                        </div>
                        <div v-if="x.unplaced" class="db-sec">
                          <h3><span>{{ m.notInPlan }}</span><span>{{ m.credits(x.unplaced) }}</span></h3>
                          <div v-for="c in x.missing" :key="c.code" class="db-item" data-test="missing-course">
                            <span class="n">{{ c.name }}<span v-if="c.retaken" class="chip bad">{{ m.retake }}</span></span><span class="cd">{{ c.code }}</span><span class="v">{{ m.cr(c.credits) }}</span>
                          </div>
                          <RouterLink class="btn sm" :to="plannerTo" data-test="add-to-plan"><Icon name="plus" size="sm" />{{ m.addToPlan }}</RouterLink>
                        </div>
                        <div v-if="x.done.length" class="db-sec">
                          <h3><span>{{ m.passed }}</span><span>{{ m.credits(x.d) }}</span></h3>
                          <div v-for="c in x.done" :key="c.code" class="db-item">
                            <span class="n">{{ c.name }}<span v-if="c.retaken" class="chip">{{ m.retake }}</span></span><span class="cd">{{ c.code }}</span><span class="v">{{ c.grade === null ? '—' : grade(c.grade) }}</span>
                          </div>
                        </div>
                        <div class="db-key"><RouterLink class="link" :to="auditTo(x.row.hash)"><i></i><span>{{ localGroupName(x.row, locale.lang) }}</span><Icon name="right" size="sm" /></RouterLink></div>
                      </div>
                    </details>
                  </template>
                </div>
              </div>
            </section>
          </div>

          <section class="card flush db-terms-card" aria-labelledby="db-t-title">
            <div class="card-head"><h2 id="db-t-title">{{ m.byTerm }}</h2></div>
            <div class="db-terms-wrap">
              <div ref="termStrip" class="db-terms" data-test="terms" @mouseover="onPreviewOver" @mouseleave="onPreviewLeave" @click="onPreviewClick">
                <RouterLink
                  v-for="t in strip"
                  :key="`${t.term.year}-${t.term.number}`"
                  :class="['db-term', { now: t.now, sel: t.index !== null && t.index === view }]"
                  :to="plannerTo"
                  :data-hi="t.index ?? undefined"
                >
                  <span class="cells">
                    <template v-for="(c, n) in t.cells" :key="n">
                      <i v-for="u in c.credits" :key="u" :class="[`g-${c.colour}`, { fail: c.state === 'fail', cur: c.state === 'cur', todo: c.state === 'todo' }]" :title="c.code ? m.cellTitle(c.code, c.name, c.credits) : undefined"></i>
                    </template>
                  </span>
                  <span class="lb">{{ termLabel(t.term, t.now) }}</span>{{ ' ' }}<span class="amount">{{ t.cells.length ? m.cr(t.credits) : m.nothingPlanned }}</span>
                  <span v-if="t.cells.length" class="forced-colours-label term-course-labels">
                    <span v-for="(c, n) in t.cells" :key="n">
                      {{ c.code || m.slot }} · {{ m[CELL_STATUS[c.state]] }}<template v-if="c.colour !== 'none'"> · {{ namesByColour.get(c.colour) }}</template>
                    </span>
                  </span>
                </RouterLink>
                <RouterLink class="db-term grad" :to="{ name: 'audit' }"><span class="cells"><Icon name="flag" /></span><span class="lb">{{ m.graduation }}</span></RouterLink>
              </div>
              <div v-if="unusualCells.length" class="db-terms-key">
                <span v-for="state in unusualCells" :key="state"><i :class="state"></i>{{ m[CELL_STATUS[state]] }}</span>
                <span v-if="hasOutsideCells"><i class="outside"></i>{{ m.outside }}</span>
              </div>
            </div>
          </section>
        </template>
      </template>
    </AuditGate>

    <Teleport to="body">
      <div ref="tipEl" :class="['db-tip', { show: tip.show && tipRow }]" role="tooltip" :aria-hidden="!tip.show" :style="{ transform: `translate(${tip.x}px,${tip.y}px)` }">
        <div v-if="tipRow" :class="groupClass(tipRow.row.colour)">
          <b><i></i>{{ rowName(tipRow.row) }}</b>
          <p><span>{{ m.passed }}</span><span>{{ m.cr(tipRow.d) }}</span></p>
          <p v-if="tipRow.c"><span>{{ m.inProgress }}</span><span>{{ m.cr(tipRow.c) }}</span></p>
          <p v-if="tipRow.row.required !== null"><span>{{ m.left }}</span><span>{{ tipRow.left === null ? '—' : m.cr(tipRow.left) }}</span></p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.g-none { --c: var(--ink-3); --on: #fff; }
.db-who { display: flex; flex-wrap: wrap; gap: 0 8px; }
.db-who .sep { color: var(--ink-3); }
.db-loading { display: grid; gap: 22px; }

.db-top { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 32px; align-items: center; }
.db-donut { position: relative; width: 184px; aspect-ratio: 1; }
.db-donut svg { display: block; width: 100%; height: 100%; overflow: visible; }
.db-donut .arc { transform-box: view-box; transform-origin: 100px 100px; transition: transform var(--dur-medium) var(--ease-out), opacity var(--dur-small) var(--ease-out); }
.db-donut .solid { fill: var(--c); }
.db-donut .cur { fill: var(--edge-strong); }
.db-donut .air { fill: color-mix(in oklab, var(--c) 16%, var(--surface-3)); }
.db-donut .rest { fill: var(--surface-3); }
.db-donut .hit { fill: transparent; cursor: pointer; }
.db-donut.focus .arc { opacity: 0.5; }
.db-donut.focus .arc.on { opacity: 1; transform: scale(1.065); }
.db-center { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; pointer-events: none; transition: opacity var(--dur-press) var(--ease-out), transform var(--dur-press) var(--ease-move); }
.db-center.swap { opacity: 0; transform: scale(0.96); }
.db-center b { font: 700 var(--fs-hero)/1 var(--display); letter-spacing: -0.035em; font-variant-numeric: proportional-nums; }
.db-center span { font-size: var(--fs-sm); color: var(--ink-3); margin-top: 4px; }
.db-center small { max-width: 100px; text-wrap: balance; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-2); margin-bottom: 4px; }

.db-stats { display: flex; flex-wrap: wrap; gap: 12px; min-width: 0; }
.db-stats > * { flex: 1 1 200px; }
.db-stat { min-width: 0; min-height: 84px; padding: 12px 16px; border-radius: var(--r-sm); background: var(--surface-2); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.db-stat.wide { flex: 1.4 1 290px; }
.db-stat .k { font-size: var(--fs-sm); color: var(--ink-2); }
.db-stat .v { margin-top: 4px; font: 600 var(--fs-2xl)/1.15 var(--display); letter-spacing: -0.025em; font-variant-numeric: proportional-nums; white-space: nowrap; }
.db-stat .v small { font: 500 var(--fs-md) var(--font); color: var(--ink-3); letter-spacing: 0; margin-left: 2px; }
.db-stat .end { display: flex; align-items: center; gap: 12px; }
.db-spark { display: block; flex: none; }
.db-spark polyline { fill: none; stroke: var(--info); stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
.db-spark g { cursor: pointer; }
.db-spark .hit { fill: transparent; }
.db-spark .dot { fill: var(--surface); stroke: var(--info); stroke-width: 1.6; transition: r var(--dur-small) var(--ease-move); }
.db-spark g.on .dot { fill: var(--info); }
.db-spark g:hover .dot { r: 4px; }

.db-tip { position: fixed; left: 0; top: 0; z-index: 80; pointer-events: none; min-width: 190px; padding: 12px; border-radius: var(--r-sm); background: var(--ink); color: var(--on-ink); font-size: var(--fs-sm); box-shadow: var(--shadow-lg); opacity: 0; transition: opacity var(--dur-press) var(--ease-out); }
.db-tip.show { opacity: 1; }
.db-tip b { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.db-tip b i { width: 10px; height: 10px; border-radius: 2px; background: var(--c); }
.db-tip p { display: flex; justify-content: space-between; gap: 16px; margin: 0; }
.db-tip p span:last-child { font-variant-numeric: tabular-nums; font-weight: 600; }

.db-main { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 22px; align-items: start; }
.db-aside { grid-column: 2; }
.db-main > .db-groups-card { grid-column: 1; grid-row: 1; }
.db-main > * { min-width: 0; }
.db-aside { display: grid; gap: 22px; }
.db-legend, .db-terms-key { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); color: var(--ink-2); }
.db-legend span, .db-terms-key span { display: inline-flex; align-items: center; gap: 8px; }
.db-legend i { width: 14px; height: 8px; border-radius: 2px; background: var(--ink-2); }
.db-legend i.cur { background: var(--edge-strong); }
.db-legend i.left { background: var(--surface-3); }

.db-groups { display: grid; gap: 4px; padding: 0 12px 12px; }
.db-g > summary, .db-together { display: grid; grid-template-columns: 26px minmax(0, 1fr) minmax(120px, 0.9fr) 72px 20px; gap: 16px; align-items: center; padding: 12px; border-radius: var(--r-sm); }
.db-g > summary { list-style: none; cursor: pointer; transition: background var(--dur-small) var(--ease-out); }
.db-g > summary::-webkit-details-marker { display: none; }
.db-g > summary:hover { background: var(--surface-2); }
.db-g.on > summary, .db-together.on { background: var(--c-soft); }
.db-g .nm { font-weight: 600; font-size: var(--fs-body); min-width: 0; overflow-wrap: anywhere; }
.db-together .nm { grid-column: 2; font-size: var(--fs-md); color: var(--ink-2); }
.cnt { grid-column: 4; text-align: right; font-variant-numeric: tabular-nums; color: var(--ink-3); font-size: var(--fs-md); white-space: nowrap; }
.db-main .on .cnt { color: var(--ink-2); }
.cnt b { font: 600 var(--fs-lg) var(--display); color: var(--ink); }
.db-g .chev { grid-column: 5; color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.db-g[open] .chev { transform: rotate(180deg); }
.db-block { border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--edge); }
.db-spoil { display: grid; gap: 16px; background: var(--surface-2); border-radius: var(--r-sm); padding: 16px; margin: 4px 0 12px; }
.db-sec h3 { display: flex; justify-content: space-between; gap: 8px; font-size: var(--fs-md); font-weight: 600; padding-bottom: 4px; }
.db-sec h3 span:last-child { color: var(--ink-3); font-weight: 500; font-variant-numeric: tabular-nums; }
.db-sec > .btn { margin-top: 8px; }
.db-g:not([open]) .db-spoil :deep(*) { transition: none; }
.db-item { display: grid; grid-template-columns: minmax(0, 1fr) auto 64px; gap: 12px; align-items: center; padding: 8px 0; font-size: var(--fs-md); }
.db-item + .db-item { border-top: 1px solid var(--edge); }
.db-item .n { min-width: 0; overflow-wrap: anywhere; }
.db-item .n .chip { margin-left: 8px; }
.cd { font: 500 var(--fs-sm) var(--mono); color: var(--ink-3); white-space: nowrap; }
.db-item .v { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.db-key a { display: inline-flex; align-items: center; gap: 8px; font-size: var(--fs-md); max-width: 100%; }
.db-key i { width: 10px; height: 10px; border-radius: 2px; background: var(--c); flex: none; }
.db-key span { min-width: 0; overflow-wrap: anywhere; }

.db-cur, .db-attn { display: grid; padding: 0 12px 12px; }
.db-cur .row, .db-attn a { display: grid; align-items: center; gap: 12px; padding: 12px; border-radius: var(--r-sm); text-decoration: none; color: inherit; transition: background var(--dur-small) var(--ease-out); }
.db-cur .row { grid-template-columns: minmax(0, 1fr) auto 44px; font-size: var(--fs-md); }
.db-cur .row > span:first-child { overflow-wrap: anywhere; }
.db-cur .gr { justify-self: end; font-weight: 600; font-variant-numeric: tabular-nums; }
.db-attn a { grid-template-columns: minmax(0, 1fr) auto 18px; }
.db-attn a > .chev { grid-column: 3; }
.db-attn b { display: block; font-size: var(--fs-body); font-weight: 600; overflow-wrap: anywhere; }
.db-attn .chev { color: var(--ink-3); }
.db-attn .copy { min-width: 0; }
.db-attn .chip { font-variant-numeric: tabular-nums; }
@media (hover: hover) { .db-cur .row:hover, .db-attn a:hover { background: var(--surface-2); } }
.db-past-sum { padding: 8px 22px 18px; }
.db-sum { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; font-size: var(--fs-body); margin: 0 0 16px; }
.db-sum dt { color: var(--ink-2); }
.db-sum dd { margin: 0; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }

.db-terms-wrap { padding: 0 22px 18px; }
.db-terms { display: flex; gap: 4px; overflow-x: auto; padding: 4px 0 8px; }
.db-term { flex: 1 0 auto; display: grid; grid-template-rows: 1fr auto auto; gap: 4px; padding: 8px; border-radius: var(--r-sm); text-decoration: none; color: var(--ink-2); }
.db-term:hover { background: var(--surface-2); }
.db-term.now { background: color-mix(in oklab, var(--info) 9%, var(--surface)); }
.db-term.sel:not(:focus-visible) { outline: 2px solid var(--info); outline-offset: -2px; }
.db-term .cells { display: grid; grid-template-columns: repeat(5, 11px); grid-auto-rows: 11px; gap: 4px; align-content: start; min-height: 72px; }
.db-term .cells i { border-radius: 2px; background: var(--c); }
.db-term .cells i.g-none { background: transparent; box-shadow: inset 0 0 0 1px var(--ink-3); }
.db-term .cells i.cur { background: repeating-linear-gradient(135deg, var(--c) 0 2px, color-mix(in oklab, var(--c) 24%, var(--surface)) 2px 4.5px); }
.db-term .cells i.todo { background: color-mix(in oklab, var(--c) 24%, var(--surface)); }
.db-term .cells i.fail { background: transparent; box-shadow: inset 0 0 0 2px var(--bad); }
.db-term .lb { font-size: var(--fs-sm); font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.db-term .amount { font-size: var(--fs-sm); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.db-term.grad .cells { place-items: start; color: var(--info); }
.db-terms-key { margin-top: 8px; }
.db-terms-key i { flex: none; width: 12px; height: 12px; border-radius: 2px; }
.db-terms-key i.cur { background: repeating-linear-gradient(135deg, var(--ink-3) 0 2px, var(--surface-3) 2px 4.5px); }
.db-terms-key i.todo { background: color-mix(in oklab, var(--ink-3) 24%, var(--surface)); }
.db-terms-key i.fail { box-shadow: inset 0 0 0 2px var(--bad); }
.db-terms-key i.outside { box-shadow: inset 0 0 0 1px var(--ink-3); }

.db-scrub-wrap.waiting { width: 210px; }
.db-scrub-wrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.db-scrub { display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: var(--r-sm); background: var(--surface-2); border: 1px solid var(--edge); }
.db-scrub button { width: 32px; height: 32px; border: 0; border-radius: var(--r-xs); background: none; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; }
.db-scrub button:hover:not(:disabled) { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); }
.db-scrub button:disabled { opacity: 0.35; cursor: default; }
.db-past .db-scrub { border-color: color-mix(in oklab, var(--info) 45%, var(--edge)); background: color-mix(in oklab, var(--info) 9%, var(--surface)); }
.db-past .db-scrub .lb { color: var(--info); }
.db-tpick-wrap { display: inline-flex; }
.db-scrub { position: relative; }
.db-scrub button.lb { width: auto; min-width: 128px; padding: 0 8px; font: 600 var(--fs-md)/1.1 var(--font); font-variant-numeric: tabular-nums; white-space: nowrap; color: inherit; }
.db-scrub .lb small { display: block; font-size: var(--fs-xs); font-weight: 600; color: var(--info); line-height: 1; }
.db-scrub button.lb[aria-expanded='true'] { background: var(--surface); box-shadow: var(--shadow-sm); }
.db-tpick {
  position: absolute; z-index: 40; top: calc(100% + 8px); right: 0; width: min(290px, calc(100vw - 32px)); max-height: 380px; overflow-y: auto; padding: 4px; display: none;
  background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg); transform-origin: top right; transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-out);
}
.db-tpick.open { display: grid; gap: 4px; }
@starting-style { .db-tpick.open { opacity: 0; transform: scale(0.96); } }
.db-scrub .db-tpick button { width: auto; height: auto; display: grid; grid-template-columns: 88px 1fr auto; gap: 8px; align-items: center; justify-items: start; padding: 8px 12px; border-radius: var(--r-sm); text-align: left; font: 500 var(--fs-md) var(--font); color: var(--ink-2); box-shadow: none; }
.db-scrub .db-tpick button:hover, .db-scrub .db-tpick button:focus-visible { background: var(--surface-2); color: var(--ink); box-shadow: none; }
.db-scrub .db-tpick button:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.db-scrub .db-tpick button[aria-selected='true']:not(:focus-visible) { background: var(--surface-3); color: var(--ink); }
.db-tpick b { font-weight: 600; color: var(--ink); }
.db-tpick button { font-variant-numeric: tabular-nums; }

.sweep { fill: none; stroke: #fff; stroke-width: 60; stroke-dasharray: 100 100; }
.db-intro .sweep { animation: dbsweep var(--dur-large) var(--ease-out) both; }
@keyframes dbsweep { from { stroke-dashoffset: 100; } }

@media (max-width: 1180px) {
  .db-main { grid-template-columns: minmax(0, 1fr); }
  .db-aside, .db-main > .db-groups-card { grid-column: 1; grid-row: auto; }
  .db-aside { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); align-items: start; }
}
@media (max-width: 760px) {
  .db-top { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 22px; }
  .db-stats { width: 100%; }
  .db-stats > .db-stat { flex: 1 1 100%; min-height: 0; }
  .db-scrub-wrap, .db-scrub-wrap.waiting { width: 100%; }
  .db-scrub { flex: 1; justify-content: space-between; }
  .db-aside { grid-template-columns: minmax(0, 1fr); }
  .db-tpick { left: 0; width: auto; }
  .db-groups { padding: 0 4px 8px; }
  .db-g > summary, .db-together { grid-template-columns: 26px minmax(0, 1fr) auto 20px; gap: 8px 12px; }
  .cnt { grid-column: 3; grid-row: 1; }
  .db-g .chev { grid-column: 4; }
  .bar { grid-column: 2 / -1; grid-row: 2; }
  .db-item { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; }
  .db-item .cd { grid-column: 1; grid-row: 2; }
  .db-item .v { grid-column: 2; grid-row: 1; }
  .db-cur, .db-attn { padding: 0 4px 8px; }
  .db-terms-wrap { padding: 0 16px 16px; }
}
</style>
