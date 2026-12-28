<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AnswerCard from '../advisor/AnswerCard.vue';
import { ADVISOR_MESSAGES } from '../advisor/messages.js';
import CourseTile from '../components/CourseTile.vue';
import { stateOfPlacement } from '../components/course-state.js';
import { termShort } from '../dashboard/dashboard.js';
import { DASHBOARD_MESSAGES } from '../dashboard/messages.js';
import ProgressSummary from '../dashboard/ProgressSummary.vue';
import RequirementGroups from '../dashboard/RequirementGroups.vue';
import TermStrip from '../dashboard/TermStrip.vue';
import { useLocale, useMessages } from '../locale.js';
import IssueCard from '../plans/IssueCard.vue';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import Icon from '../shell/Icon.vue';
import LangButton from '../shell/LangButton.vue';
import ThemeButton from '../shell/ThemeButton.vue';
import { EXAMPLE_QUESTION, exampleAnswer } from './example-answer.js';
import { eased, mix, span, useSize } from './scroll.js';
import { AVERAGES, COURSES, EARNED, groupNames, groupSpec, NOW, progressNow, RULE_COURSE, RULE_ISSUE, RULE_TERM, TERMS, termStrip, TOTAL } from './student.js';

const props = defineProps<{ at: number; phone: boolean; height: number }>();
const locale = useLocale();
const router = useRouter();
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

const VISIT = 'home';
const OPEN_GROUP = 'elec';
const OPENS_AT = 0.27;
const TO_GROUP = { from: 0.17, to: 0.27 };
const TO_TERMS = { from: 0.33, to: 0.39 };
const ABOVE_GROUP_PX = 72;
const BELOW_TERMS_PX = 20;
const TOP_FADE_PX = 44;
const CLOSED: ReadonlySet<string> = new Set();
const OPENED: ReadonlySet<string> = new Set([OPEN_GROUP]);
const PLANNER = { name: 'plans' };
const mainTerm = () => 'main' as const;
const rows = computed(() => progressNow(locale.lang));
const gpa = { value: AVERAGES.at(-1)!.cumulative, change: null, line: AVERAGES.map(({ cumulative }, index) => ({ index, value: cumulative, label: '' })) };
const graduation = computed(() => ({ test: 'target-graduation', label: dm.value.targetGraduation, value: dm.value.targetTerm(TERMS.at(-1)!, 'main') }));
const opened = computed(() => (props.at > OPENS_AT ? OPENED : CLOSED));
const stage = ref<HTMLElement | null>(null);
const dashboard = ref<HTMLElement | null>(null);
const { height: stageHeight } = useSize(stage);
const { height: dashboardHeight } = useSize(dashboard);
const hiddenBelow = computed(() => Math.max(0, dashboardHeight.value + BELOW_TERMS_PX - stageHeight.value));
const groupTop = computed(() => (dashboardHeight.value ? (dashboard.value?.querySelector<HTMLElement>(`[data-group="${OPEN_GROUP}"]`)?.offsetTop ?? 0) : 0));
const pageScroll = computed(() => {
  const atGroup = Math.min(hiddenBelow.value, Math.max(0, groupTop.value - ABOVE_GROUP_PX));
  return mix(eased(props.at, TO_GROUP.from, TO_GROUP.to) * atGroup, hiddenBelow.value, eased(props.at, TO_TERMS.from, TO_TERMS.to));
});

const BREAKS_AT = 0.52;
const MOVE = { from: 0.6, to: 0.66 };
const LIFT = 0.03;
const HALFWAY = 0.5;
const THREE_TERMS_FIT = 678;
const BOARD = {
  phone: { firstTerm: 9, row: 150, tile: 103, tileHeight: 104, gap: 8, left: 9, top: 36 },
  desktop: { firstTerm: 8, row: 142, tile: 172, tileHeight: 120, gap: 10, left: 107, top: 11 },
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
const PLACED = stateOfPlacement([]);
const movedState = computed(() => (breaks.value ? stateOfPlacement([RULE_ISSUE]) : PLACED));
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
            <ProgressSummary :rows="rows" :passed="EARNED" :total="TOTAL" :remaining="TOTAL - EARNED" :gpa="gpa" :term="graduation" :selected="NOW - 1" :once="VISIT" />
            <RequirementGroups :rows="rows" :open="opened" :kind-of="mainTerm" :planner-to="PLANNER" />
            <TermStrip :terms="termStrip(locale.lang)" :selected="NOW" :group-names="groupNames(locale.lang)" :kind-of="mainTerm" :planner-to="PLANNER" />
          </div>
        </div>

        <div :class="['screen', { on: screen === 'plans' }]">
          <div class="planner">
            <div class="board" :style="boardSizes">
              <section v-for="row in terms" :key="row.index" :class="['trow', { over: row.over }]">
                <p><b>{{ row.label }}</b><span>{{ pm.credits(row.credits) }}</span></p>
                <div class="tiles">
                  <CourseTile v-for="t in row.tiles" :key="t.code" class="tile" :code="t.code" :name="t.label" :credits="t.credits" :group="t.colour" :state="PLACED" />
                </div>
              </section>
              <CourseTile class="tile moved" :style="movedAt" :code="moved.code" :name="moved.label" :credits="moved.credits" :group="moved.colour" :state="movedState" :drag="lifted ? 'lifted' : null" />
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

.scroller { position: relative; display: grid; gap: 16px; }

.planner { display: grid; grid-template-columns: minmax(0, 1fr) 216px; gap: 16px; }
.board { position: relative; display: grid; gap: var(--gap); align-content: start; }
.trow { height: var(--row); display: grid; grid-template-columns: 88px minmax(0, 1fr); align-items: start; padding: 10px 0 10px 18px; border-radius: var(--r); background: var(--surface-2); border: 1px solid var(--edge); transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out); }
.trow.over { border-color: var(--info); box-shadow: 0 0 0 2px var(--info); background: var(--surface); }
.trow > p { display: grid; gap: 3px; }
.trow > p b { font-size: var(--fs-md); font-weight: 600; white-space: nowrap; }
.trow > p span { font-size: var(--fs-xs); color: var(--ink-3); }
.tiles { display: flex; gap: var(--gap); }
.board .tile { flex: none; width: var(--tile); height: var(--tile-height); transition: none; }
.board .moved { position: absolute; left: 0; top: 0; }
.rail { list-style: none; margin: 0; padding: 0 16px; align-self: start; opacity: 0; transform: translateY(16px); transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-large) var(--ease-out); }
.rail :deep(.vitem) { border-top: 0; }
.phone .planner { grid-template-columns: minmax(0, 1fr); gap: 12px; }
.phone .trow { grid-template-columns: minmax(0, 1fr); align-content: start; padding: 9px 8px; gap: 7px; }
.phone .trow > p { display: flex; justify-content: space-between; align-items: baseline; line-height: 19px; }
.phone .board .tile { grid-template-rows: 22px minmax(0, 1fr) var(--line-height); gap: 4px; padding-top: 8px; }
.phone .tile :deep(.course-say .icon) { display: none; }
.phone .tile :deep(:is(.course-top, .course-line)) { padding-inline: 8px 2px; }
.phone .tile :deep(.course-name) { align-self: start; margin-inline: 8px; }
.phone .tile :deep(.course-credits) { display: none; }
.phone .tile :deep(.course-name) { font-size: var(--fs-xs); line-height: 16px; }

.chat { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: 16px; padding-bottom: 24px; max-width: 760px; margin: 0 auto; }
.talk { overflow: hidden; display: grid; align-content: start; gap: 18px; padding-top: 12px; }
.question { justify-self: end; max-width: 85%; padding: 10px 14px; border-radius: var(--r) var(--r) var(--r-xs) var(--r); background: var(--hi); font: inherit; letter-spacing: inherit; }
.reply { opacity: 0; transform: translateY(24px); transition: opacity var(--dur-large) var(--ease-out), transform var(--dur-scene) var(--ease-out); }
.show { opacity: 1; transform: none; }
.composer { display: flex; gap: 8px; }
.composer .input { display: flex; align-items: center; }
.composer .placeholder { color: var(--ink-3); }
.window:not(.phone) .talk { zoom: 1.2; }
.phone .chat { gap: 10px; padding-bottom: 14px; }
.phone .talk { gap: 12px; padding-top: 2px; }
.phone .composer .input { font-size: var(--fs-md); }
.caret { display: inline-block; width: 2px; height: 1.1em; margin-left: 2px; vertical-align: -0.18em; background: var(--info); }
</style>
