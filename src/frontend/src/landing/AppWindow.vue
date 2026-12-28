<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useRouter } from 'vue-router';
import AnswerCard from '../advisor/AnswerCard.vue';
import { ADVISOR_MESSAGES } from '../advisor/messages.js';
import CourseTile from '../components/CourseTile.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { DONUT, termShort, type SegmentKind } from '../dashboard/dashboard.js';
import { DASHBOARD_MESSAGES } from '../dashboard/messages.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import IssueCard from '../plans/IssueCard.vue';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import Icon from '../shell/Icon.vue';
import LangButton from '../shell/LangButton.vue';
import ThemeButton from '../shell/ThemeButton.vue';
import { EXAMPLE_QUESTION, exampleAnswer } from './example-answer.js';
import { eased, mix, span, useIntro, useSize } from './scroll.js';
import { COURSES, EARNED, groupSpec, IN_PROGRESS, LANDING_GROUPS, NOW, progressAt, ringAt, RULE_COURSE, RULE_ISSUE, RULE_NEEDS, RULE_TERM, TERMS, TOTAL } from './student.js';

const props = defineProps<{ at: number; phone: boolean; height: number }>();
const id = useId();
const locale = useLocale();
const router = useRouter();
const intro = useIntro();
const dm = useMessages(DASHBOARD_MESSAGES);
const pm = useMessages(PLANNER_MESSAGES);
const am = useMessages(ADVISOR_MESSAGES);

const PLANS_FROM = 0.42;
const ADVISOR_FROM = 0.745;
const SIDEBAR = ['dashboard', 'calendar', 'audit', 'transcript', 'explorer', 'plans', 'advisor', 'guides'] as const;
type Screen = 'dashboard' | 'plans' | 'advisor';
const screen = computed<Screen>(() => (props.at < PLANS_FROM ? 'dashboard' : props.at < ADVISOR_FROM ? 'plans' : 'advisor'));
const menus = new Map(router.getRoutes().map((route) => [route.name, route.meta.menu]));
const menu = computed(() =>
  SIDEBAR.flatMap((name) => {
    const entry = menus.get(name);
    return entry ? [{ name, icon: entry.icon, text: entry.label[locale.lang] }] : [];
  }),
);
const title = computed(() => menu.value.find((entry) => entry.name === screen.value)?.text);

const OPEN_GROUP = 'elec';
const OPENS_AT = 0.27;
const GROUP_SCROLL = { from: 0.17, to: 0.27 };
const BELOW_GROUPS_PX = 20;
const TOP_FADE_PX = 44;
const ring = ringAt(NOW);
const RING_CLASS: Record<SegmentKind, string> = { d: 'solid', c: 'cur', left: 'air' };
const arcs = ring.flatMap(({ state, kind, path }) => (state ? [{ kind, path, classes: [RING_CLASS[kind], groupClass(state.row.colour as GroupId)] }] : []));
const rows = computed(() =>
  progressAt(NOW).map((state, i) => {
    const group = LANDING_GROUPS[i]!;
    const bar: BarSegment[] = [
      { key: 'passed', value: state.d, tone: group.colour },
      { key: 'in-progress', value: state.c, tone: 'planned' },
    ];
    return { ...group, label: group.name[locale.lang], done: state.d, bar };
  }),
);
const opened = computed(() => props.at > OPENS_AT);
const missing = computed(() =>
  COURSES.filter((c) => c.group === OPEN_GROUP && c.term > NOW).map((c) => ({ ...c, label: c.name[locale.lang], when: termShort(TERMS[c.term]!, 'main', locale.lang) })),
);
const stage = ref<HTMLElement | null>(null);
const dashboard = ref<HTMLElement | null>(null);
const { height: stageHeight } = useSize(stage);
const { height: dashboardHeight } = useSize(dashboard);
const hiddenBelow = computed(() => Math.max(0, dashboardHeight.value + BELOW_GROUPS_PX - stageHeight.value));
const pageScroll = computed(() => eased(props.at, GROUP_SCROLL.from, GROUP_SCROLL.to) * hiddenBelow.value);

const BREAKS_AT = 0.52;
const MOVE = { from: 0.6, to: 0.66 };
const LIFT = 0.03;
const HALFWAY = 0.5;
const THREE_TERMS_FIT = 600;
const BOARD = {
  phone: { firstTerm: 9, row: 134, tile: 99, tileHeight: 88, gap: 8, left: 15, top: 36 },
  desktop: { firstTerm: 8, row: 130, tile: 172, tileHeight: 94, gap: 14, left: 107, top: 19 },
};
const board = computed(() => (props.phone ? { ...BOARD.phone, firstTerm: props.height < THREE_TERMS_FIT ? RULE_TERM : BOARD.phone.firstTerm } : BOARD.desktop));
const shift = computed(() => eased(props.at, MOVE.from, MOVE.to));
const breaks = computed(() => props.at > BREAKS_AT && shift.value < HALFWAY);
const settled = computed(() => shift.value >= HALFWAY);
const lifted = computed(() => shift.value > 0 && shift.value < 1);
const tile = (code: string) => {
  const course = COURSES.find((c) => c.code === code)!;
  return { ...course, label: course.name[locale.lang], colour: groupSpec(course.group).colour };
};
const moved = computed(() => tile(RULE_COURSE));
const movedTerm = computed(() => (settled.value ? RULE_TERM + 1 : RULE_TERM));
const terms = computed(() =>
  TERMS.map((term, index) => ({ term, index }))
    .slice(board.value.firstTerm)
    .map(({ term, index }) => {
      const tiles = COURSES.filter((c) => c.term === index && c.code !== RULE_COURSE).map((c) => tile(c.code));
      const credits = tiles.reduce((sum, c) => sum + c.credits, index === movedTerm.value ? moved.value.credits : 0);
      return { index, label: termShort(term, 'main', locale.lang), tiles, credits, over: lifted.value && index === RULE_TERM + 1 };
    }),
);
const movedAt = computed(() => {
  const { firstTerm, row, tile: width, gap, left, top } = board.value;
  const fromColumn = terms.value[RULE_TERM - firstTerm]!.tiles.length;
  const toColumn = terms.value[RULE_TERM + 1 - firstTerm]!.tiles.length;
  const x = left + mix(fromColumn, toColumn, shift.value) * (width + gap);
  const y = top + mix(RULE_TERM - firstTerm, RULE_TERM + 1 - firstTerm, shift.value) * (row + gap);
  return { transform: `translate3d(${x}px, ${y}px, 0) scale(${1 + LIFT * Math.sin(Math.PI * shift.value)})` };
});
const boardSizes = computed(() => ({ '--row': `${board.value.row}px`, '--tile': `${board.value.tile}px`, '--tile-height': `${board.value.tileHeight}px`, '--gap': `${board.value.gap}px` }));
const issueText = computed(() => pm.value.issue[RULE_ISSUE.code](RULE_ISSUE, { requirementName: () => null }));

const TYPING = { from: 0.76, to: 0.8 };
const ANSWERS_AT = 0.815;
const question = computed(() => EXAMPLE_QUESTION[locale.lang]);
const typed = computed(() => question.value.slice(0, Math.round(span(props.at, TYPING.from, TYPING.to) * question.value.length)));
const answered = computed(() => props.at > ANSWERS_AT);
const answer = computed(() => exampleAnswer(locale.lang));
const NO_PLANS = new Map<string, string>();
</script>

<template>
  <div :class="['window', { phone }]" :style="{ height: `${height}px` }">
    <aside v-if="!phone" class="side">
      <p class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="17" height="17" rx="5" fill="var(--core)" /><rect x="21" y="2" width="17" height="17" rx="8.5" fill="var(--phys)" /><rect x="2" y="21" width="17" height="17" rx="8.5" fill="var(--pol)" /><rect x="21" y="21" width="17" height="17" rx="5" fill="var(--elec)" /></svg>OmniCourse</p>
      <ul><li v-for="entry in menu" :key="entry.name" :class="{ on: entry.name === screen }"><Icon :name="entry.icon" />{{ entry.text }}</li></ul>
      <div class="side-foot"><ThemeButton class="side-toggle" /><LangButton class="side-toggle" /></div>
    </aside>
    <div class="body">
      <p class="page-title">{{ title }}</p>
      <div ref="stage" class="screens">
        <div :class="['screen', 'fades', { on: screen === 'dashboard' }]" :style="{ '--fade': `${Math.min(pageScroll, TOP_FADE_PX)}px` }">
          <div ref="dashboard" class="scroller" :style="{ transform: `translate3d(0, ${-pageScroll}px, 0)` }">
            <div class="card top">
              <div class="ring">
                <svg :viewBox="`0 0 ${DONUT.size} ${DONUT.size}`">
                  <mask :id="`${id}-sweep`"><circle class="sweep" :cx="DONUT.size / 2" :cy="DONUT.size / 2" :r="DONUT.sweepRadius" pathLength="1" :stroke-dashoffset="1 - intro" :transform="`rotate(-90 ${DONUT.size / 2} ${DONUT.size / 2})`" /></mask>
                  <path v-for="(arc, i) in arcs.filter((part) => part.kind === 'left')" :key="`left-${i}`" :class="arc.classes" :d="arc.path" />
                  <g :mask="`url(#${id}-sweep)`">
                    <path v-for="(arc, i) in arcs.filter((part) => part.kind !== 'left')" :key="i" :class="arc.classes" :d="arc.path" />
                  </g>
                </svg>
                <p><b>{{ Math.round(intro * EARNED) }}</b><span>{{ dm.ofCredits(TOTAL) }}</span><span>{{ dm.creditsLeft(TOTAL - EARNED) }}</span></p>
              </div>
              <div class="stats">
                <p><span>{{ dm.inProgress }}</span><b>{{ IN_PROGRESS }}<small>{{ dm.creditUnit }}</small></b></p>
                <p><span>{{ dm.targetGraduation }}</span><b>{{ termShort(TERMS.at(-1)!, 'main', locale.lang) }}</b></p>
              </div>
            </div>
            <div class="card groups">
              <h3>{{ dm.groupsTitle }}</h3>
              <div v-for="row in rows" :key="row.id" :class="['group', { open: opened && row.id === OPEN_GROUP }]">
                <div class="line">
                  <GroupGlyph :group="row.colour" size="sm" /><span class="nm">{{ row.label }}</span>
                  <ProgressBar class="bar" :label="row.label" :max="row.required" :value="row.done" :segments="row.bar" amount="none" />
                  <span class="cnt"><b>{{ row.done }}</b>/{{ row.required }}</span>
                  <Icon name="down" size="sm" />
                </div>
                <div v-if="row.id === OPEN_GROUP" class="fold"><div>
                  <p v-for="course in missing" :key="course.code" class="item"><span>{{ course.label }}</span><code>{{ course.code }}</code><span class="when">{{ course.when }}</span></p>
                </div></div>
              </div>
            </div>
          </div>
        </div>

        <div :class="['screen', { on: screen === 'plans' }]">
          <div class="planner">
            <div class="board" :style="boardSizes">
              <section v-for="row in terms" :key="row.index" :class="['trow', { over: row.over }]">
                <p><b>{{ row.label }}</b><span>{{ pm.credits(row.credits) }}</span></p>
                <div class="tiles">
                  <CourseTile v-for="t in row.tiles" :key="t.code" :class="['tile', { needs: breaks && t.code === RULE_NEEDS }]" :code="t.code" :name="t.label" :credits="t.credits" :group="t.colour" density="compact" />
                </div>
              </section>
              <CourseTile :class="['tile', 'moved', { bad: breaks, lifted }]" :style="movedAt" :code="moved.code" :name="moved.label" :credits="moved.credits" :group="moved.colour" density="compact" />
            </div>
            <ul :class="['card', 'rail', { show: breaks || settled }]"><IssueCard :class="{ gone: settled }" :issue="RULE_ISSUE" :icon="settled ? 'check' : 'alert'" :text="issueText" :place="null" /></ul>
          </div>
        </div>

        <div :class="['screen', { on: screen === 'advisor' }]">
          <div class="chat">
            <div class="talk">
              <h3 :class="['question', 'reply', { show: answered }]">{{ question }}</h3>
              <div :class="['reply', { show: answered }]"><AnswerCard :answer="answer" :sharing="false" :plan-names="NO_PLANS" /></div>
            </div>
            <div class="composer"><p class="input"><span v-if="typed && !answered">{{ typed }}<i class="caret" /></span><span v-else class="placeholder">{{ am.placeholder }}</span></p><span class="btn primary icon-only"><Icon name="send" /></span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.window { display: grid; grid-template-columns: 212px minmax(0, 1fr); width: 1180px; border-radius: var(--r-lg); overflow: hidden; background: var(--bg); border: 1px solid var(--edge-strong); box-shadow: 0 50px 100px -30px rgba(16, 24, 40, 0.4), var(--shadow-lg); font-size: var(--fs-body); }
.window.phone { grid-template-columns: minmax(0, 1fr); width: 372px; }
.side { display: flex; flex-direction: column; background: var(--surface); border-right: 1px solid var(--edge); padding: 20px 14px; }
.brand { display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: var(--fs-lg); letter-spacing: -0.02em; padding: 0 6px 18px; }
.brand svg { width: 26px; height: 26px; }
.side ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.side li { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 7px 10px; border-radius: var(--r-sm); font-size: var(--fs-md); font-weight: 500; color: var(--ink-2); transition: background-color var(--dur-medium) var(--ease-out), color var(--dur-medium) var(--ease-out); }
.side-foot { margin-top: auto; padding-bottom: 14px; display: grid; gap: 3px; }
.side :deep(.side-toggle) { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 7px 10px; border: 0; background: none; font-size: var(--fs-md); font-weight: 500; color: var(--ink-3); }
.side :deep(.side-toggle .icon) { width: 18px; height: 18px; }
.side :deep(.side-toggle .ico) { width: 18px; display: grid; place-items: center; }
.side li .icon { width: 18px; height: 18px; color: var(--ink-3); transition: color var(--dur-medium) var(--ease-out); }
.side li.on { background: var(--surface-3); color: var(--ink); font-weight: 600; }
.side li.on .icon { color: var(--info); }

.body { position: relative; display: grid; grid-template-rows: auto minmax(0, 1fr); padding: 24px 28px 0; min-width: 0; }
.page-title { font: 700 var(--fs-3xl)/1.1 var(--display); letter-spacing: -0.03em; padding-bottom: 16px; }
.screens { position: relative; overflow: hidden; margin: 0 -28px; }
.screen { position: absolute; inset: 0; padding: 2px 28px; opacity: 0; transform: translateY(34px); visibility: hidden; transition: opacity var(--dur-large) var(--ease-out), transform var(--dur-scene) var(--ease-out), visibility 0s var(--dur-large); }
.screen.on { opacity: 1; transform: none; visibility: visible; transition-delay: 0s; }
.phone .body { padding: 20px 14px 0; }
.phone .page-title { font-size: var(--fs-2xl); padding: 0 4px 12px; }
.phone .screens { margin: 0 -14px; }
.phone .screen { padding: 2px 14px; }
.fades { mask-image: linear-gradient(transparent, #000 var(--fade)); }

.scroller { display: grid; gap: 16px; }
.top { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 30px; align-items: center; padding: 20px 26px; }
.ring { position: relative; width: 184px; height: 184px; }
.ring svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sweep { fill: none; stroke: #fff; stroke-width: 34; stroke-dasharray: 1; }
.solid { fill: var(--c); }
.cur { fill: var(--edge-strong); }
.air { fill: color-mix(in oklab, var(--c) 16%, var(--surface-3)); }
.ring p { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
.ring b { font: 700 var(--fs-hero)/1 var(--display); letter-spacing: -0.035em; }
.ring span { font-size: var(--fs-sm); color: var(--ink-3); margin-top: 4px; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; }
.stats p { padding: 16px; border-radius: var(--r-sm); background: var(--surface-2); display: grid; gap: 4px; }
.stats b { font: 600 var(--fs-2xl)/1.1 var(--display); letter-spacing: -0.025em; }
.stats small { margin-left: 4px; font: 500 var(--fs-md) var(--font); color: var(--ink-3); letter-spacing: 0; }
.stats span { font-size: var(--fs-sm); color: var(--ink-2); }
.phone .top { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 16px; padding: 20px 16px 16px; }
.phone .stats p { padding: 12px 14px; }

.groups { padding: 18px 14px 14px; }
.groups h3 { font-size: var(--fs-lg); padding: 0 10px 6px; }
.line { display: grid; grid-template-columns: 26px minmax(0, 1fr) minmax(0, 0.9fr) 72px 20px; gap: 16px; align-items: center; padding: 14px 10px; }
.nm { font-weight: 600; }
.cnt { text-align: right; color: var(--ink-3); font-size: var(--fs-md); white-space: nowrap; }
.cnt b { font: 600 var(--fs-lg) var(--display); color: var(--ink); }
.line > .icon { color: var(--ink-3); transition: transform var(--dur-large) var(--ease-move); }
.open .line > .icon { transform: rotate(180deg); }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--dur-large) var(--ease-move); }
.open .fold { grid-template-rows: 1fr; }
.fold > div { overflow: hidden; border-radius: var(--r-sm); background: var(--surface-2); padding: 0 16px; }
.item span { text-wrap: balance; }
.item { display: grid; grid-template-columns: minmax(0, 1fr) auto 76px; gap: 12px; font-size: var(--fs-md); align-items: center; padding: 11px 0; }
.item + .item { border-top: 1px solid var(--edge); }
.item code { font: 500 var(--fs-sm) var(--mono); color: var(--ink-3); }
.item .when { text-align: right; font-size: var(--fs-md); color: var(--ink-2); white-space: nowrap; }
.phone .line { grid-template-columns: 26px minmax(0, 1fr) auto; gap: 6px 10px; padding: 10px 6px; }
.phone .line .bar { grid-column: 1 / -1; grid-row: 2; }
.phone .line > .icon { display: none; }
.phone .nm { font-size: var(--fs-md); }
.phone .item { grid-template-columns: minmax(0, 1fr) auto; }
.phone .item code { display: none; }

.planner { display: grid; grid-template-columns: minmax(0, 1fr) 216px; gap: 16px; }
.board { position: relative; display: grid; gap: var(--gap); align-content: start; }
.trow { height: var(--row); display: grid; grid-template-columns: 88px minmax(0, 1fr); align-items: start; padding: 17px 0 17px 18px; border-radius: var(--r); background: var(--surface-2); border: 1px solid var(--edge); transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out); }
.trow.over { border-color: var(--info); box-shadow: 0 0 0 2px var(--info); background: var(--surface); }
.trow > p { display: grid; gap: 3px; }
.trow > p b { font-size: var(--fs-md); font-weight: 600; white-space: nowrap; }
.trow > p span { font-size: var(--fs-xs); color: var(--ink-3); }
.tiles { display: flex; gap: var(--gap); }
.board .tile { flex: none; width: var(--tile); height: var(--tile-height); transition: box-shadow var(--dur-medium) var(--ease-out), border-color var(--dur-medium) var(--ease-out); }
.board .moved { position: absolute; left: 0; top: 0; }
.board .moved.bad { border-color: var(--bad); box-shadow: 0 0 0 1px var(--bad); }
.board .moved.lifted { border-color: var(--info); box-shadow: 0 0 0 1px var(--info), var(--shadow-lg); }
.board .needs { border-color: var(--ink-2); box-shadow: 0 0 0 1px var(--ink-2); }
.rail { list-style: none; margin: 0; padding: 0 16px; align-self: start; opacity: 0; transform: translateY(16px); transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-large) var(--ease-out); }
.rail :deep(.vitem) { border-top: 0; }
.phone .planner { grid-template-columns: minmax(0, 1fr); gap: 12px; }
.phone .trow { grid-template-columns: minmax(0, 1fr); align-content: start; padding: 9px 14px; gap: 7px; }
.phone .trow > p { display: flex; justify-content: space-between; align-items: baseline; line-height: 19px; }
.phone .board .tile { padding: 8px; }
.phone .tile :deep(.course-credits) { display: none; }
.phone .tile :deep(.course-name) { font-size: var(--fs-xs); line-height: 1.25; -webkit-line-clamp: 3; line-clamp: 3; }

.chat { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: 16px; padding-bottom: 24px; max-width: 760px; margin: 0 auto; }
.talk { overflow: hidden; display: grid; align-content: start; gap: 18px; padding-top: 12px; }
.question { justify-self: end; max-width: 85%; padding: 10px 14px; border-radius: var(--r) var(--r) var(--r-xs) var(--r); background: var(--hi); font: inherit; letter-spacing: inherit; }
.reply { opacity: 0; transform: translateY(24px); transition: opacity var(--dur-large) var(--ease-out), transform var(--dur-scene) var(--ease-out); }
.show { opacity: 1; transform: none; }
.composer { display: flex; gap: 8px; }
.composer .input { display: flex; align-items: center; min-height: 44px; }
.composer .placeholder { color: var(--ink-3); }
.composer .btn { flex: none; width: 44px; min-height: 44px; }
.window:not(.phone) .talk { zoom: 1.2; }
.phone .chat { gap: 10px; padding-bottom: 14px; }
.phone .talk { gap: 12px; padding-top: 2px; }
.phone .composer .input { font-size: var(--fs-md); }
.caret { display: inline-block; width: 2px; height: 1.1em; margin-left: 2px; vertical-align: -0.18em; background: var(--info); }
</style>
