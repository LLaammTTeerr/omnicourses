<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { fetchAcademicCalendar, type CalendarEvent } from '../calendar/api.js';
import { spanIn } from '../calendar/present.js';
import Skeleton from '../components/Skeleton.vue';
import { fetchCourse, type Course } from '../curriculum/api.js';
import { localGroupName } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import { stepIn } from '../motion.js';
import { fetchNotifications, type Notification } from '../notifications/api.js';
import { NOTIFICATION_MESSAGES } from '../notifications/messages.js';
import type { Onboarding } from '../onboarding/api.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import { fetchPlan, fetchPlanIssues, fetchPlans, type Plan, type PlanIssues } from '../plans/api.js';
import { placedViolations, shortCount } from '../plans/board.js';
import { readLastPlan } from '../plans/last-plan.js';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { currentTermNow, vietnamDate, type Term } from '../terms.js';
import { useAuth } from '../auth/store.js';
import AuditCourseDrawer from '../audit/AuditCourseDrawer.vue';
import AuditGate from '../audit/AuditGate.vue';
import CourseOutcome from '../audit/CourseOutcome.vue';
import type { CourseCoverage, CourseStatus, TermKind } from '../audit/api.js';
import type { GroupId } from '../groups.js';
import { calendarEnd, colourClass, Dashboard, termShort, type Colour, type TermCourse } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';
import ProgressSummary, { type GpaFigure, type TermFigure } from './ProgressSummary.vue';
import RequirementGroups from './RequirementGroups.vue';
import TermPicker, { type PickerTerm } from './TermPicker.vue';
import TermStrip from './TermStrip.vue';
import { AUDIT_MESSAGES } from '../audit/messages.js';
import { codeLook, conditionAnchor, conditionLabel, formatAverage, shownGroups, useAudit } from '../audit/present.js';

const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);
const am = useMessages(AUDIT_MESSAGES);
const nm = useMessages(NOTIFICATION_MESSAGES);
const pm = useMessages(PLANNER_MESSAGES);
const auth = useAuth();
const router = useRouter();
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);

const retry = runThenFocus(reload, heading);

usePageTitle(() => am.value.dashboardTitle);

const NOTIFICATIONS_SHOWN = 10;
const LANGUAGE_CONDITION = 'foreign_language_standard';
const CHECKED_ELSEWHERE = /^(group|combined):|^total_credits$/;

interface Extras {
  plan: Plan | null;
  check: { planName: string; issues: PlanIssues } | null;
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

interface PlanWithIssues {
  plan: Plan | null;
  issues: PlanIssues | null;
}

async function planWithIssues(id: string): Promise<PlanWithIssues> {
  const [plan, issues] = await Promise.all([settled(fetchPlan(id)), settled(fetchPlanIssues(id))]);
  return { plan, issues };
}

async function loadPlan(): Promise<Pick<Extras, 'plan' | 'check'>> {
  const last = readLastPlan();
  const askedAhead = last ? planWithIssues(last) : null;
  const list = await settled(fetchPlans());
  const plans = list?.plans ?? [];
  const chosen = plans.find((p) => p.id === last) ?? [...plans].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!chosen) return { plan: null, check: null };
  const { plan, issues } = await (askedAhead && chosen.id === last ? askedAhead : planWithIssues(chosen.id));
  return { plan, check: issues && { planName: chosen.name, issues } };
}

async function loadExtras(): Promise<void> {
  const [planned, notifications, calendar, onboarding] = await Promise.all([
    loadPlan(),
    settled(fetchNotifications(NOTIFICATIONS_SHOWN)),
    settled(fetchAcademicCalendar()),
    settled(useOnboarding().load()),
  ]);
  extras.value = {
    ...planned,
    notifications: notifications?.notifications ?? [],
    calendar: calendar?.events ?? [],
    targetGraduationTerm: onboarding?.targetGraduationTerm ?? null,
  };
}

const catalog = shallowRef<ReadonlyMap<string, Course>>(new Map());
const dash = computed(() =>
  audit.value
    ? new Dashboard({ audit: audit.value, plan: extras.value?.plan ?? null, today: currentTermNow(), catalog: catalog.value })
    : null,
);

watch(
  () => (dash.value?.plannedOutsideCurriculum() ?? []).filter((code) => !catalog.value.has(code)).join(),
  async (codes) => {
    if (!codes) return;
    const courses = await Promise.all(codes.split(',').map((code) => settled(fetchCourse(code))));
    catalog.value = new Map([...catalog.value, ...courses.flatMap((course) => (course ? [[course.code, course] as const] : []))]);
  },
);

const selected = ref(0);
watch(
  () => dash.value?.nowIndex,
  (now) => {
    if (now !== undefined) selected.value = now;
  },
  { immediate: true },
);

const kindOf = (term: Term): TermKind | null => dash.value?.kindOf(term) ?? null;
const short = (term: Term): string => termShort(term, kindOf(term), locale.lang);
const average = (value: number | null | undefined): string => formatAverage(value ?? null, locale.lang);
const history = computed(() => dash.value?.history ?? []);
const nowIndex = computed(() => dash.value?.nowIndex ?? 0);
const snap = computed(() => dash.value?.snapshot(Math.min(selected.value, nowIndex.value), locale.lang) ?? null);
const strip = computed(() => dash.value?.strip(locale.lang) ?? []);
const coursesInLongestTerm = computed(() => Math.max(1, ...(audit.value?.terms ?? []).map((term) => term.attempts.length)));
const namesByColour = computed(() => new Map<Colour, string>((dash.value?.rows ?? []).filter((row) => row.kind === 'group').reverse().map((row) => [row.colour, localGroupName(row, locale.lang)])));
const hasTranscript = computed(() => (audit.value?.terms.length ?? 0) > 0);
const termCredits = computed(() => (snap.value?.live ? (audit.value?.credits.inProgressTowardTotal ?? 0) : (snap.value?.summary?.credits ?? 0)));

const plannerTo = computed(() => (extras.value?.plan ? { name: 'plan', params: { id: extras.value.plan.id } } : { name: 'plans' }));
const statusOf = ({ inProgress, failed }: TermCourse): CourseStatus => (inProgress ? 'in_progress' : failed ? 'failed' : 'passed');
const auditTo = (hash: string | null) => ({ name: 'audit', ...(hash && { hash }) });

const focus = ref<string | null>(null);
const open = ref<ReadonlySet<string>>(new Set());
function toggle(key: string, on: boolean): void {
  const next = new Set(open.value);
  if (on) next.add(key);
  else next.delete(key);
  open.value = next;
}

const shownCourse = shallowRef<{ course: CourseCoverage; colour: GroupId } | null>(null);
function showCourse(code: string): void {
  if (!audit.value) return;
  shownCourse.value = shownGroups(audit.value).flatMap(({ group, colour }) => group.courses.filter((course) => course.code === code && course.status !== 'counted_in_other_group').map((course) => ({ course, colour })))[0] ?? null;
}

const pickerTerms = computed<PickerTerm[]>(() => [
  ...history.value.map((term, index) => ({ index, name: short(term.term), average: m.value.gpaOf(average(term.average)), credits: m.value.credits(term.credits) })),
  ...(dash.value ? [{ index: nowIndex.value, name: short(dash.value.liveTerm), average: null, credits: null }] : []),
]);
const pickerLabel = computed(() => (snap.value ? short(snap.value.term) + (snap.value.live ? m.value.now : '') : ''));

const termCourses = ref<HTMLElement | null>(null);
watch(() => snap.value?.index, (index, before) => {
  if (index !== undefined && before !== undefined) stepIn(termCourses.value, index > before);
}, { flush: 'post' });
const lastGraded = computed(() => (snap.value?.live ? nowIndex.value - 1 : selected.value));
const gpa = computed<GpaFigure>(() => {
  const change = snap.value && dash.value?.gpaChange(snap.value.index);
  return {
    value: (snap.value?.live ? audit.value?.gpa.accumulatedAverage : snap.value?.summary?.cumulativeAccumulatedAverage) ?? null,
    change: change ? { points: change.change, since: short(change.since) } : null,
    line: history.value.flatMap(({ term, cumulativeAccumulatedAverage: value }, index) => (value === null ? [] : [{ index, value, label: `${short(term)} · ${average(value)}` }])),
  };
});

const target = computed(() => extras.value?.targetGraduationTerm ?? null);
const termFigure = computed<TermFigure>(() => {
  const summary = snap.value?.summary;
  if (summary) return { test: 'term-gpa', label: m.value.termGpa, value: average(summary.average), unit: '/10', note: m.value.yearNumber(summary.cumulativeYearLevel) };
  if (!target.value) return { test: 'term-gpa-pending', label: m.value.termGpa, value: m.value.noTermGrades, pending: true };
  return {
    test: 'target-graduation',
    label: m.value.targetGraduation,
    value: m.value.targetTerm(target.value, kindOf(target.value)),
    note: calendarEnd(extras.value?.calendar ?? [], target.value),
    hint: m.value.termSection(target.value, kindOf(target.value)),
  };
});
const remaining = computed(() => (snap.value ? (dash.value?.standingAt(snap.value.index).remaining ?? null) : null));

interface AttentionItem {
  icon: IconName;
  tone: 'bad' | 'warn' | 'info';
  failedGrade?: number | null;
  problems?: number;
  mark?: string;
  when?: string;
  title: string;
  to: object;
}

const attention = computed<AttentionItem[]>(() => {
  const a = audit.value;
  const now = dash.value;
  if (!a || !now) return [];
  const items: AttentionItem[] = [];
  const failed = now.snapshot(now.nowIndex, locale.lang).rows.filter((x) => x.row.kind === 'group').flatMap((x) => x.fail).filter((course) => !now.isPlaced(course.code));
  for (const c of failed) items.push({ icon: 'x', tone: 'bad', failedGrade: c.grade, title: c.name, to: plannerTo.value });
  const check = extras.value?.check;
  if (check) {
    const violations = placedViolations(check.issues).length;
    if (violations) items.push({ icon: 'alert', tone: 'bad', problems: violations, title: m.value.fixPlan(check.planName), to: plannerTo.value });
    const incomplete = shortCount(check.issues.coverage);
    if (incomplete) items.push({ icon: 'checklist', tone: 'warn', mark: pm.value.groupsShort(incomplete), title: m.value.completePlan(check.planName), to: plannerTo.value });
  }
  const language = [...a.graduation.unmet, ...a.graduation.notChecked].find((c) => c.id === LANGUAGE_CONDITION);
  if (language) items.push({ icon: 'globe', tone: 'warn', title: language.status === 'not_met' ? m.value.noLanguageCertificate : m.value.checkLanguage, to: auditTo(conditionAnchor(language)) });
  for (const c of a.graduation.unmet.filter((c) => c.id !== LANGUAGE_CONDITION && !CHECKED_ELSEWHERE.test(c.id))) {
    items.push({ icon: 'flag', tone: 'warn', title: conditionLabel(a, c, am.value, locale.lang), to: auditTo(conditionAnchor(c)) });
  }
  const slots = now.slotCredits();
  if (slots) items.push({ icon: 'columns', tone: 'warn', mark: m.value.credits(slots), title: m.value.chooseElectives, to: plannerTo.value });
  const today = vietnamDate(new Date());
  for (const n of extras.value?.notifications ?? []) {
    if (n.readAt || n.links.length === 0 || (n.event && n.event.endsOn < today)) continue;
    if (n.kind === 'registration_soon' && n.event && n.event.startsOn <= today) continue;
    const opened = n.kind === 'registration_open' && n.event && n.event.startsOn < today;
    const link = n.links[0]!;
    const to = link === 'planner' ? plannerTo.value : { name: link === 'calendar' ? 'calendar' : 'audit' };
    items.push({
      icon: n.event ? 'calendar' : 'bell',
      tone: 'info',
      title: opened ? m.value.registrationIsOpen : nm.value.kinds[n.kind],
      ...(n.event && { when: spanIn(n.event, (iso) => formatDate(iso, locale.lang)) }),
      to,
    });
  }
  return items;
});

onMounted(loadExtras);
</script>

<template>
  <div :class="['page', 'dashboard-page', { 'db-past': snap && !snap.live }]">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ am.dashboardTitle }}</h1>
        <p v-if="auth.user" class="db-who" data-test="who">
          <span class="person">{{ auth.user.displayName }}</span>
          <span v-for="part in [auth.user.className, auth.user.studentId].filter(Boolean)" :key="part!">{{ part }}</span>
        </p>
      </div>
      <TermPicker v-if="snap && hasTranscript" :terms="pickerTerms" :selected="snap.index" :label="pickerLabel" @pick="selected = $event" />
      <div v-else-if="status === 'loading'" class="db-scrub-wait" aria-hidden="true"><Skeleton shape="block" height="var(--control)" /></div>
    </header>

    <AuditGate :status="status" :data="data" transcript-first @retry="retry">
      <template #skeleton>
        <div class="db-main">
          <div class="card db-top-wait">
            <Skeleton shape="circle" width="204px" />
            <div><Skeleton v-for="n in 2" :key="n" shape="block" height="84px" /></div>
          </div>
          <div class="card flush"><Skeleton shape="row" :count="4" :columns="2" /></div>
          <div class="card flush"><Skeleton shape="row" :count="7" /></div>
        </div>
      </template>
      <template #default="{ audit: a }">
        <div v-if="snap" class="db-main">
          <ProgressSummary
            :rows="snap.rows"
            :passed="snap.passed"
            :total="a.credits.totalRequired"
            :remaining="remaining"
            :gpa="gpa"
            :term="termFigure"
            :selected="lastGraded"
            :focus="focus"
            @focus="focus = $event"
            @open="router.push(auditTo($event.hash))"
            @pick="selected = $event"
          >
            <template v-if="attention.length" #default>
              <section class="db-attn-box" aria-labelledby="db-attn-title" data-test="attention">
                <div class="attn-head"><h2 id="db-attn-title">{{ m.attention }}</h2><RouterLink class="link" :to="{ name: 'notifications' }" data-test="inbox">{{ nm.title }}</RouterLink></div>
                <div class="db-attn">
                  <RouterLink v-for="(item, i) in attention" :key="i" :to="item.to">
                    <span :class="['mark', `tone-${item.tone}`]" aria-hidden="true"><Icon :name="item.icon" /></span>
                    <span class="copy">
                      <b>{{ item.title }}</b>
                      <CourseOutcome v-if="item.failedGrade !== undefined" status="failed" result="graded" :grade="item.failedGrade" />
                      <span v-else-if="item.problems" class="chip bad tl"><Icon name="alert" size="sm" /><span>{{ m.problems(item.problems) }}</span></span>
                      <span v-else-if="item.mark" class="chip">{{ item.mark }}</span>
                      <span v-else-if="item.when" class="when">{{ item.when }}</span>
                    </span>
                    <Icon name="chev" size="sm" class="chev" />
                  </RouterLink>
                </div>
              </section>
            </template>
          </ProgressSummary>

          <div class="db-aside">
            <section class="card flush" aria-labelledby="db-term-title" data-test="term-card">
              <div class="card-head db-term-head">
                <h2 id="db-term-title">{{ m.termSection(snap.term, kindOf(snap.term)) }}</h2>
                <span v-if="!snap.live" class="meta">{{ m.credits(termCredits) }}</span>
                <span v-else-if="termCredits > 0" class="meta" data-test="credits-in-progress">{{ m.inProgressCredits(termCredits) }}</span>
                <span v-else class="meta" aria-hidden="true"></span>
              </div>
              <div ref="termCourses" class="card-rows db-cur" :style="{ '--slots': coursesInLongestTerm }">
                <RouterLink v-for="(c, i) in snap.courses" :key="`${c.code}-${i}`" class="row" :to="{ name: 'explorer', query: { course: c.code } }">
                  <span class="name" :title="c.name">{{ c.name }}</span>
                  <span><span :class="['code', 'c', colourClass(c.colour), codeLook(statusOf(c))]">{{ c.code }}</span></span>
                  <CourseOutcome :status="statusOf(c)" :result="c.result" :grade="c.grade" />
                </RouterLink>
                <div v-if="!snap.courses.length" class="none">
                  <span>{{ m.noCoursesThisTerm }}</span>
                  <RouterLink v-if="snap.live" class="btn sm action" :to="plannerTo">{{ m.planThisTerm }}</RouterLink>
                </div>
              </div>
            </section>
          </div>

          <RequirementGroups :rows="snap.rows" :open="open" :focus="focus" @toggle="toggle" @focus="focus = $event" @course="showCourse" />
          <TermStrip :terms="strip" :selected="snap.index" :group-names="namesByColour" :kind-of="kindOf" :planner-to="plannerTo" @pick="selected = $event" />
        </div>
        <AuditCourseDrawer :audit="a" :shown="shownCourse" @close="shownCourse = null" />
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.g-none { --c: var(--ink-3); --on: var(--surface); }
.db-who { display: flex; flex-wrap: wrap; gap: 0 8px; overflow-wrap: anywhere; }
.db-who > span + span::before { content: '· ' / ''; color: var(--ink-3); }
@media (min-width: 961px) {
  .db-who .person { display: none; }
  .db-who .person + span::before { content: none; }
}
.db-scrub-wait { width: 274px; }
.db-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.db-top-wait { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 28px; align-items: center; }
.db-top-wait > div { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 12px; }
.db-aside { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 22px; }
.db-aside > section { container-type: inline-size; }
.db-term-head { display: grid; justify-content: start; gap: 2px; }
.db-term-head .meta { min-height: 1lh; }
.db-cur { --row: 48px; grid-auto-rows: minmax(48px, auto); align-content: start; min-height: calc(var(--slots) * var(--row) + 12px); }
.db-cur .row, .db-attn a { display: grid; align-items: center; gap: 12px; padding: 8px var(--row-pad); border-radius: var(--r-sm); text-decoration: none; color: inherit; transition: background-color var(--dur-small) var(--ease-out); }
.db-cur .row { grid-template-columns: 76px minmax(0, 1fr) 76px; font-size: var(--fs-md); }
.db-cur .row > :nth-child(2) { order: -1; }
.db-cur .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.none { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px var(--row-pad); color: var(--ink-2); }
.db-attn-box { display: grid; gap: 8px; min-width: 0; }
.attn-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.attn-head h2 { font-size: var(--fs-md); font-weight: 600; }
.db-attn { display: grid; gap: 8px; }
.db-attn a { grid-template-columns: 40px minmax(0, 1fr) 16px; min-height: 60px; padding: 10px 12px 10px 10px; background: var(--surface-2); }
.db-attn .mark { display: grid; place-items: center; width: 40px; height: 40px; border-radius: var(--r-sm); background: color-mix(in oklab, var(--tone) 14%, var(--surface)); color: color-mix(in oklab, var(--tone) 80%, var(--ink)); }
.tone-bad { --tone: var(--bad); }
.tone-warn { --tone: var(--warn); }
.tone-info { --tone: var(--info); }
.db-attn .chev { color: var(--ink-3); }
.db-attn b { display: block; font-size: var(--fs-body); font-weight: 600; overflow-wrap: anywhere; }
.db-attn .copy { display: grid; justify-items: start; gap: 4px; min-width: 0; }
.db-attn .when { font-size: var(--fs-md); color: var(--ink-2); font-variant-numeric: tabular-nums; }
@media (hover: hover) {
  .db-cur .row:hover { background: var(--surface-2); }
  .db-attn a:hover { background: var(--surface-3); }
}
@media screen and (min-width: 1280px) {
  .db-main { grid-template-columns: minmax(0, 1fr) 320px; align-items: start; }
  .db-main > * { grid-column: 1 / -1; }
  .db-main > .db-aside { grid-area: 2 / 2; grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; align-self: stretch; }
  .db-main > .db-groups-card { grid-area: 2 / 1; align-self: stretch; }
}
@container (max-width: 480px) {
  .db-cur { --row: 64px; grid-auto-rows: var(--row); }
  .db-cur .row { grid-template-columns: minmax(0, 1fr) 76px; gap: 4px 12px; }
  .db-cur .row > :nth-child(2) { grid-row: 2; order: 0; }
  .db-cur .row > :last-child { grid-area: 1 / 2 / span 2; }
}
@media (max-width: 1160px) { .db-top-wait > div { grid-template-columns: minmax(0, 1fr); } }
@media screen and (max-width: 760px) {
  .db-scrub-wait { width: 100%; }
  .db-top-wait { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 22px; }
  .db-top-wait > div { width: 100%; }
}
</style>
