<script setup lang="ts">
import { computed, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termName } from '../terms.js';
import type { PlanIssue, PlanIssueKind } from './api.js';
import { issueId, type AttachedIssues } from './board.js';
import CoverageList from './CoverageList.vue';
import IssueCard from './IssueCard.vue';
import IssueCounts from './IssueCounts.vue';
import { KIND_STYLE, placedIssues, violationsIn } from './issue-view.js';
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

const ofKind = (kind: PlanIssueKind) => placedIssues(props.attached).filter((issue) => issue.kind === kind);
const unknowns = computed(() => ofKind('unknown'));
const coverage = computed(() => props.attached?.report.coverage ?? null);
const short = computed(() => [...(coverage.value?.groups ?? []), ...(coverage.value?.combinedMinimums ?? [])].filter((g) => !g.met).length);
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
const icon = (c: { issue: PlanIssue; state: string }) => (c.state === 'gone' ? 'check' : KIND_STYLE[c.issue.kind].icon);
</script>

<template>
  <div ref="body" class="side-body" tabindex="-1">
    <div class="live">
      <template v-if="preview">
        <Icon name="refresh" size="sm" :class="{ spin: previewDelta === null }" />
        <span role="status" data-test="issues-preview">{{ preview.label }}<template v-if="previewDelta !== null"> · {{ m.previewDelta(previewDelta) }}</template><span v-else class="sr-only"> · {{ m.dropChecking }}</span><span class="sr-only"><span v-for="c in previewNew" :key="c.id" data-test="preview-new">{{ m.issueTitle[c.issue.code] }}{{ m.issue[c.issue.code](c.issue, ctx) }}</span></span></span>
      </template>
      <template v-else>
        <IssueCounts v-if="attached && cards.length" :count="(kind) => (kind === 'unknown' ? 0 : ofKind(kind).length)" />
        <p v-else-if="attached" class="none" data-test="no-issues">
          <Icon :name="short || unknowns.length ? 'info' : 'check'" size="sm" :class="{ ok: !short && !unknowns.length }" />{{ m.nothingToFix }}
        </p>
        <span v-if="status === 'loading'" role="status" data-test="checking"><Icon name="refresh" size="sm" class="spin" /><span class="sr-only">{{ m.checking }}</span></span>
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
      <TransitionGroup v-if="cards.length" tag="ul" name="list" class="issue-list">
        <IssueCard
          v-for="(c, i) in cards"
          :key="c.id"
          :class="c.state"
          :style="{ '--i': i }"
          :issue="c.issue"
          :text="m.issue[c.issue.code](c.issue, ctx)"
          :place="c.issue.term ? termName(c.issue.term, locale.lang) : null"
          :icon="icon(c)"
          :data-test="c.state === 'gone' ? 'issue-gone' : `issue-${c.issue.kind}`"
        >
          <template v-if="!preview && tileOf(c.issue) !== undefined" #default>
            <button class="btn sm" type="button" data-test="go-to" @click="emit('focusTile', tileOf(c.issue)!)">{{ m.goTo }}</button>
            <slot name="issue-action" :issue="c.issue" />
          </template>
        </IssueCard>
      </TransitionGroup>

      <details v-if="unknowns.length" class="unknowns" data-test="unknowns">
        <summary><Icon name="chev" size="sm" />{{ m.kinds.unknown }} ({{ unknowns.length }})</summary>
        <UnknownIssueList :issues="unknowns" />
      </details>

      <section v-if="coverage" class="coverage" data-test="coverage">
        <h3>{{ m.coverage }}<span v-if="short" class="short" data-test="groups-short">{{ m.groupsShort(short) }}</span></h3>
        <CoverageList :groups="coverage.groups" :minimums="coverage.combinedMinimums" :earned="earned" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.side-body { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 16px; min-width: 0; }
.side-body:focus { outline: none; }
.live { display: flex; align-items: center; gap: 8px; min-height: 26px; margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.issue-list { list-style: none; margin: 0; padding: 0; }
.none { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--ink); font-weight: 600; font-size: var(--fs-md); }
.none .icon { flex: none; color: var(--ink-3); }
.none .icon.ok { color: var(--ok); }
summary { display: flex; align-items: center; gap: 8px; list-style: none; cursor: pointer; font-weight: 600; font-size: var(--fs-md); padding: 4px 0; }
summary::-webkit-details-marker { display: none; }
summary .icon { transition: transform var(--dur-small) var(--ease-out); }
details[open] summary .icon { transform: rotate(90deg); }
details[open] { display: grid; gap: 8px; }
.unknowns, .coverage { border-top: 1px solid var(--line); padding-top: 16px; }
.coverage { display: grid; gap: 12px; }
.coverage h3 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; font-size: var(--fs-md); font-weight: 600; }
.short { font-size: var(--fs-sm); font-weight: 500; color: var(--ink-2); }
</style>
