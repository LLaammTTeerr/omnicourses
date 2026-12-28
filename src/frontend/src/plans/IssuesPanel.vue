<script setup lang="ts">
import { computed, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { REGULATION_URL } from '../shell/messages.js';
import { termName } from '../terms.js';
import type { PlanIssue } from './api.js';
import { issueId, shortCount, type AttachedIssues } from './board.js';
import CoverageList from './CoverageList.vue';
import { clause, groupByCode, KIND_STYLE, placedIssues, violationsIn, type IssueBlock } from './issue-view.js';
import { PLANNER_MESSAGES, type IssueContext } from './messages.js';
import UnknownIssueList from './UnknownIssueList.vue';

const props = defineProps<{
  attached: AttachedIssues | null;
  status: 'loading' | 'failed' | 'idle';
  ctx: IssueContext;
  preview: { label: string; attached: AttachedIssues | null } | null;
  earned: ReadonlyMap<string, number> | null;
}>();
const emit = defineEmits<{ retry: []; focusTile: [key: number] }>();
const locale = useLocale();
const m = useMessages(PLANNER_MESSAGES);
const body = ref<HTMLElement | null>(null);
const retry = runThenFocus(() => emit('retry'), body);

const unknowns = computed(() => placedIssues(props.attached).filter((issue) => issue.kind === 'unknown'));
const coverage = computed(() => props.attached?.report.coverage ?? null);
const short = computed(() => (coverage.value ? shortCount(coverage.value) : 0));
const tileOf = (issue: PlanIssue) => props.attached?.tileOf.get(issue);

const listed = (attached: AttachedIssues | null) => placedIssues(attached).filter((issue) => issue.kind !== 'unknown');

const cards = computed(() => {
  const next = props.preview?.attached;
  const now = listed(props.attached);
  if (!next) return now.map((issue) => ({ issue, state: '' as const, id: issueId(issue) }));
  const nowIds = new Set(now.map(issueId));
  const nextIds = new Set(listed(next).map(issueId));
  return [
    ...listed(next).map((issue) => ({ issue, state: nowIds.has(issueId(issue)) ? ('' as const) : ('new' as const), id: issueId(issue) })),
    ...now.filter((i) => !nextIds.has(issueId(i))).map((issue) => ({ issue, state: 'gone' as const, id: `${issueId(issue)}|gone` })),
  ];
});
const previewNew = computed(() => cards.value.filter((c) => c.state === 'new' && c.issue.kind === 'violation'));
const previewDelta = computed(() => (props.preview?.attached ? violationsIn(props.preview.attached).length - violationsIn(props.attached).length : null));
type Card = (typeof cards.value)[number];
type Block = IssueBlock<Card>;
const blocks = computed(() => groupByCode(cards.value));
const remaining = (block: Block) => block.rows.filter((row) => row.state !== 'gone').length;
const isLinked = (block: Block) => block.citations.every((citation) => clause(citation) !== null);
const cited = (block: Block) => block.citations.join(', ');
const canGoTo = (issue: PlanIssue) => !props.preview && tileOf(issue) !== undefined;
const sentence = (issue: PlanIssue) => m.value.issue[issue.code](issue, props.ctx);
const place = (issue: PlanIssue) => (issue.term ? termName(issue.term, locale.lang) : '');
const hasFigure = (issue: PlanIssue) => issue.credits !== null && issue.limit !== null;

function fact(issue: PlanIssue): string {
  if (issue.requiredTerm) return termName(issue.requiredTerm, locale.lang);
  if (issue.code === 'not_offered') return m.value.onlyInTerms(issue.offeredTermNumbers);
  return issue.missingCourseCodes.join(', ');
}
</script>

<template>
  <div ref="body" class="side-body" tabindex="-1">
    <div class="live" :class="{ quiet: !preview && attached && cards.length }">
      <template v-if="preview">
        <Icon name="refresh" size="sm" :class="{ spin: previewDelta === null }" />
        <span role="status" data-test="issues-preview">{{ preview.label }}<template v-if="previewDelta !== null"> · {{ m.previewDelta(previewDelta) }}</template><span v-else class="sr-only"> · {{ m.dropChecking }}</span><span class="sr-only"><span v-for="c in previewNew" :key="c.id" data-test="preview-new">{{ m.issueTitle[c.issue.code] }}{{ m.issue[c.issue.code](c.issue, ctx) }}</span></span></span>
      </template>
      <template v-else>
        <p v-if="attached && !cards.length" class="none" data-test="no-issues">
          <Icon :name="short || unknowns.length ? 'info' : 'check'" size="sm" :class="{ ok: !short && !unknowns.length }" />{{ m.nothingToFix }}
        </p>
        <span v-if="status === 'loading'" role="status" data-test="checking"><Icon v-if="!attached" name="refresh" size="sm" class="spin" /><span class="sr-only">{{ m.checking }}</span></span>
      </template>
    </div>

    <div v-if="status === 'failed'" class="callout bad" role="alert" data-test="issues-failed">
      <Icon name="alert" size="sm" />
      <div>
        <p>{{ m.checkFailed }} <template v-if="attached">{{ m.previousCheckShown }}</template></p>
        <button class="btn sm" type="button" @click="retry">{{ m.retry }}</button>
      </div>
    </div>

    <template v-if="attached">
      <section v-for="block in blocks" :key="block.id" :class="['block', block.kind, { gone: !remaining(block) }]" data-test="issue-block">
        <header class="vhead">
          <Icon :name="remaining(block) ? KIND_STYLE[block.kind].icon : 'check'" size="sm" class="mark" />
          <h3><span class="sr-only">{{ m.kinds[block.kind] }}: </span>{{ m.issueTitle[block.code] }}</h3>
          <span v-if="remaining(block) > 1" class="count" data-test="issue-count">{{ remaining(block) }}</span>
          <a v-if="isLinked(block)" class="rule" :href="REGULATION_URL" target="_blank" rel="noopener noreferrer" :title="m.sourceTitle(cited(block))" :aria-label="`${m.seeRule}: ${cited(block)}`" data-test="citation"><Icon name="external" size="sm" /></a>
        </header>
        <TransitionGroup tag="ul" name="list" class="issue-list">
          <li v-for="(c, i) in block.rows" :key="c.id" :class="['vitem', c.state]" :style="{ '--i': i }" :data-test="c.state === 'gone' ? 'issue-gone' : `issue-${c.issue.kind}`">
            <component
              :is="canGoTo(c.issue) ? 'button' : 'div'"
              class="line"
              :type="canGoTo(c.issue) ? 'button' : undefined"
              :title="sentence(c.issue)"
              :data-test="canGoTo(c.issue) ? 'go-to' : undefined"
              v-on="canGoTo(c.issue) ? { click: () => emit('focusTile', tileOf(c.issue)!) } : {}"
            >
              <span class="where"><b v-if="c.issue.courseCode">{{ c.issue.courseCode }}</b><span>{{ place(c.issue) }}</span></span>
              <span class="fact" aria-hidden="true" data-test="issue-fact"><template v-if="hasFigure(c.issue)"><b>{{ c.issue.credits }}</b> / {{ c.issue.limit }}</template><b v-else>{{ fact(c.issue) }}</b></span>
              <span class="sr-only sentence" data-test="issue-text">{{ sentence(c.issue) }}</span>
              <span v-if="canGoTo(c.issue)" class="sr-only">{{ m.goTo }}</span>
            </component>
            <div v-if="canGoTo(c.issue)" class="vacts"><slot name="issue-action" :issue="c.issue" /></div>
          </li>
        </TransitionGroup>
        <p v-if="!isLinked(block)" class="cited" data-test="citation">{{ cited(block) }}</p>
      </section>

      <section v-if="coverage" class="coverage" data-test="coverage">
        <h3>{{ m.coverage }}<span v-if="short" class="sr-only" data-test="groups-short">{{ m.groupsShort(short) }}</span><span class="unit">{{ m.creditsUnit }}</span></h3>
        <CoverageList :groups="coverage.groups" :minimums="coverage.combinedMinimums" :earned="earned" />
      </section>

      <details v-if="unknowns.length" class="unknowns" data-test="unknowns">
        <summary><Icon name="chev" size="sm" />{{ m.kinds.unknown }} ({{ unknowns.length }})</summary>
        <UnknownIssueList :issues="unknowns" />
      </details>
    </template>
  </div>
</template>

<style scoped>
.side-body { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 12px; min-width: 0; }
.side-body:focus { outline: none; }
.live { position: relative; display: flex; align-items: center; gap: 8px; min-height: 24px; margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.live.quiet { position: absolute; min-height: 0; }
.block { --tone: var(--bad); min-width: 0; }
.block.flag { --tone: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.block.gone { --tone: var(--ok); }
.vhead { display: flex; align-items: center; gap: 8px; min-height: 28px; }
.mark { flex: none; color: var(--tone); }
.vhead h3 { min-width: 0; font-size: var(--fs-md); font-weight: 600; }
.count { color: var(--ink-3); font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
.rule { flex: none; display: grid; place-items: center; width: 28px; height: 28px; margin: 0 -6px 0 auto; border-radius: var(--r-xs); color: var(--ink-3); }
.issue-list { list-style: none; margin: 0; padding: 0; }
.vitem { position: relative; min-width: 0; font-size: var(--fs-sm); break-inside: avoid; }
.line { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; width: 100%; margin: 0; padding: 4px 0 4px 24px; border: 0; border-radius: var(--r-xs); background: none; color: var(--ink-2); font: inherit; font-size: var(--fs-sm); text-align: left; }
button.line { cursor: pointer; }
@media (hover: hover) {
  button.line:hover { background: var(--surface-3); }
  .rule:hover { color: var(--ink); }
}
.where { display: inline-flex; flex-wrap: wrap; gap: 0 8px; min-width: 0; }
.where b { font-weight: 600; color: var(--ink); }
.fact { margin-left: auto; font-variant-numeric: tabular-nums; }
.fact b { font-weight: 600; color: var(--tone); }
.gone .where, .gone .fact { text-decoration: line-through; }
.vacts { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 0 4px 24px; }
.vacts:empty { display: none; }
.cited { margin: 0; padding-left: 24px; font-size: var(--fs-sm); color: var(--ink-3); overflow-wrap: anywhere; }
.none { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--ink); font-weight: 600; font-size: var(--fs-md); }
.none .icon { flex: none; color: var(--ink-3); }
.none .icon.ok { color: var(--ok); }
summary { display: flex; align-items: center; gap: 8px; list-style: none; cursor: pointer; font-size: var(--fs-sm); color: var(--ink-3); padding: 4px 0; }
summary::-webkit-details-marker { display: none; }
summary .icon { transition: transform var(--dur-small) var(--ease-spring); }
details[open] summary .icon { transform: rotate(90deg); }
details[open] { display: grid; gap: 8px; }
.coverage { display: grid; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
.coverage h3 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; font-size: var(--fs-md); font-weight: 600; }
.unit { font-size: var(--fs-sm); font-weight: 400; color: var(--ink-3); }
@media print {
  .sentence { position: static; flex-basis: 100%; width: auto; height: auto; margin: 0; overflow: visible; clip: auto; clip-path: none; white-space: normal; }
  .rule { display: none; }
}
</style>
