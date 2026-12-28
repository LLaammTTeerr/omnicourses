<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import { useAsyncLoad } from '../async-load.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ProgressBar from '../components/ProgressBar.vue';
import Skeleton from '../components/Skeleton.vue';
import { usePageTitle } from '../page-title.js';
import type { PlanIssueKind } from '../plans/api.js';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import CoverageList from '../plans/CoverageList.vue';
import IssueCard from '../plans/IssueCard.vue';
import IssueCounts from '../plans/IssueCounts.vue';
import UnknownIssueList from '../plans/UnknownIssueList.vue';
import PlanBoard from '../plans/PlanBoard.vue';
import Icon from '../shell/Icon.vue';
import { termName } from '../terms.js';
import { fetchSharedPlan, type SharedPlanIssue } from './api.js';
import { SHARING_MESSAGES } from './messages.js';
import { buildBoard, curriculumMeta as curriculumMetaOf, issueLists, orderedGroups, shortCount, withheldTitles as withheldTitlesOf, wordIssue } from './view.js';

const props = defineProps<{ token: string }>();

const locale = useLocale();
const m = useMessages(SHARING_MESSAGES);
const planner = useMessages(PLANNER_MESSAGES);

let ownedRobotsMeta: HTMLMetaElement | null = null;
let previousRobotsMeta: { el: HTMLMetaElement; content: string } | null = null;

onMounted(() => {
  const existing = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (existing) {
    previousRobotsMeta = { el: existing, content: existing.content };
    existing.content = 'noindex, nofollow';
  } else {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    ownedRobotsMeta = meta;
  }
});

onBeforeUnmount(() => {
  if (ownedRobotsMeta) {
    ownedRobotsMeta.remove();
    ownedRobotsMeta = null;
  } else if (previousRobotsMeta) {
    previousRobotsMeta.el.content = previousRobotsMeta.content;
    previousRobotsMeta = null;
  }
});

const { status, data: shared, error, reload } = useAsyncLoad(
  'the shared plan',
  () => fetchSharedPlan(props.token),
  () => props.token,
  { oldData: 'dropped with its key' },
);
const page = ref<HTMLElement | null>(null);

const retry = runThenFocus(reload, page);

const notShared = computed(() => status.value === 'loaded' && shared.value === null);

usePageTitle(() => shared.value?.name ?? (notShared.value ? m.value.notSharedTitle : m.value.sharedPlanTitle));

const wordSharedIssue = (issue: SharedPlanIssue) => wordIssue(planner.value, issue, locale.lang);

const curriculumMeta = computed(() => (shared.value ? curriculumMetaOf(shared.value.curriculum, locale.lang, m.value) : ''));
const withheldTitles = computed(() => (shared.value ? withheldTitlesOf(shared.value, planner.value) : []));
const terms = computed(() => (shared.value ? buildBoard(shared.value, locale.lang, planner.value) : []));

const lists = computed(() => issueLists(shared.value?.issues ?? []));
const issuesOfKind = (kind: PlanIssueKind) => lists.value.byKind[kind];
const listedIssues = computed(() => lists.value.listed);
const unknownIssues = computed(() => lists.value.byKind.unknown);

const orderedCoverageGroups = computed(() => (shared.value?.coverage ? orderedGroups(shared.value.coverage) : []));
const allShared = computed(() => withheldTitles.value.length === 0 && unknownIssues.value.length === 0 && shortGroupsCount.value === 0);
const shortGroupsCount = computed(() => (shared.value?.coverage ? shortCount(shared.value.coverage) : 0));

function printPlan(): void {
  window.print();
}
</script>

<template>
  <div ref="page" class="page shared-plan-page" tabindex="-1" :aria-busy="status === 'loading'">
    <template v-if="status !== 'loaded'">
      <h1>{{ m.sharedPlanTitle }}</h1>
      <LoadSwap v-if="status === 'loading'" status="loading" :failed-text="m.viewLoadFailed">
        <template #skeleton><div class="shared-skeleton" data-test="shared-loading"><Skeleton v-for="n in 3" :key="n" shape="block" height="320px" /></div></template>
      </LoadSwap>
      <div v-else class="callout bad" role="alert" data-test="shared-failed">
        <Icon name="alert" />
        <div class="failed-body">
          <p>{{ statusOf(error) === 429 ? m.rateLimited : m.viewLoadFailed }}</p>
          <button class="btn sm" type="button" data-test="retry" @click="retry">{{ m.retry }}</button>
        </div>
      </div>
    </template>

    <div v-else-if="notShared" class="card not-shared" data-test="not-shared">
      <span class="not-shared-icon"><Icon name="lock" size="lg" /></span>
      <h1>{{ m.notSharedTitle }}</h1>
      <p>{{ m.notSharedBody }}</p>
      <RouterLink class="btn" :to="{ name: 'home' }">{{ m.backHome }}</RouterLink>
    </div>

    <template v-else-if="shared">
      <header class="page-head">
        <div>
          <h1>{{ shared.name }}</h1>
          <ul class="meta">
            <li class="readonly-banner" data-test="readonly-banner"><Icon name="lock" size="sm" />{{ m.readonlyBanner }}</li>
            <li v-if="shared.ownerName" data-test="owner-name">{{ m.sharedBy(shared.ownerName) }}</li>
            <li data-test="curriculum-meta">{{ curriculumMeta }}</li>
            <li data-test="updated-at">{{ m.updatedAt(formatDateTime(shared.updatedAt, locale.lang)) }}</li>
          </ul>
        </div>
        <button class="btn no-print" type="button" data-test="print-pdf" @click="printPlan"><Icon name="download" size="sm" />{{ m.printPdf }}</button>
      </header>

      <section v-if="shared.coverage" class="card total" data-test="shared-total">
        <p data-test="graduation-verdict"><b>{{ planner.graduation[shared.coverage.graduation] }}</b></p>
        <ProgressBar v-if="shared.coverage.totalRequired" :label="planner.creditsLabel" :max="shared.coverage.totalRequired" :value="shared.coverage.totalCredits" size="large" />
      </section>

      <div data-test="shared-terms">
        <h2 class="sr-only">{{ planner.termsLabel }}</h2>
        <div v-if="terms.length === 0" class="card" data-test="empty-terms"><EmptyState icon="columns" :title="m.emptyTerms" /></div>
        <PlanBoard v-else :terms="terms" id-prefix="shared" />
      </div>

      <div class="details">
        <section class="card detail" aria-labelledby="shared-issues-title" data-test="shared-issues">
          <h2 id="shared-issues-title">{{ planner.issuesTitle }}</h2>
          <IssueCounts v-if="listedIssues.length" :count="(kind) => issuesOfKind(kind).length" />
          <ul v-if="listedIssues.length" class="issue-list">
            <IssueCard
              v-for="(issue, idx) in listedIssues"
              :key="idx"
              :issue="issue"
              :text="wordSharedIssue(issue)"
              :place="issue.term ? termName(issue.term, locale.lang) : null"
              :data-test="`issue-${issue.kind}`"
            />
          </ul>
          <p v-else class="none" data-test="no-issues"><Icon :name="allShared ? 'check' : 'info'" size="sm" :class="{ ok: allShared }" />{{ withheldTitles.length ? m.noIssuesPartialTitle : planner.nothingToFix }}</p>
          <div v-if="withheldTitles.length" class="withheld" role="note" data-test="withheld-checks-notice">
            <h3>{{ m.withheldTitle }}</h3>
            <ul><li v-for="title in [...withheldTitles, m.requirementProgress]" :key="title">{{ title }}</li></ul>
          </div>
          <div v-if="unknownIssues.length" class="unknowns" data-test="shared-unknowns">
            <h3>{{ planner.kinds.unknown }} ({{ unknownIssues.length }})</h3>
            <UnknownIssueList :issues="unknownIssues" />
          </div>
        </section>
        <section v-if="shared.coverage" class="card detail" aria-labelledby="shared-coverage-title" data-test="shared-coverage">
          <h2 id="shared-coverage-title">{{ planner.coverage }}</h2>
          <CoverageList :groups="orderedCoverageGroups" :minimums="shared.coverage.combinedMinimums" />
        </section>
      </div>

      <p class="privacy-note" data-test="privacy-footer">{{ m.privacyFooter }}</p>
    </template>
  </div>
</template>

<style scoped>
.shared-plan-page { max-width: 1400px; gap: 16px; }
.shared-skeleton { display: grid; grid-template-columns: repeat(auto-fit, minmax(244px, 1fr)); gap: 12px; }
.failed-body { display: grid; gap: 8px; justify-items: start; }
.not-shared { max-width: 560px; margin: 32px auto; padding: 48px 22px; display: grid; gap: 12px; justify-items: center; text-align: center; }
.not-shared h1 { font-size: var(--fs-2xl); }
.not-shared p { margin: 0 0 8px; color: var(--ink-2); }
.not-shared-icon { display: grid; place-items: center; width: 48px; height: 48px; border-radius: var(--r); background: var(--surface-2); color: var(--ink-3); }
.page-head > div { min-width: 0; flex: 1 1 320px; }
.page-head h1 { overflow-wrap: anywhere; }
.meta { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); color: var(--ink-2); }
.readonly-banner { display: inline-flex; align-items: center; gap: 4px; }
.total { display: grid; gap: 12px; padding: 16px; }
.total p { margin: 0; }
.total b { font-size: var(--fs-lg); font-weight: 600; }
.details { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 16px; align-items: start; }
.detail { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 16px; }
.detail h2 { font-size: var(--fs-lg); }
.detail h3 { font-size: var(--fs-md); font-weight: 600; }
.issue-list { list-style: none; margin: 0; padding: 0; }
.none { display: flex; align-items: center; gap: 8px; margin: 0; font-size: var(--fs-md); }
.none .icon { flex: none; color: var(--ink-3); }
.none .icon.ok { color: var(--ok); }
.withheld, .unknowns { display: grid; gap: 8px; padding-top: 16px; border-top: 1px solid var(--line); }
.withheld ul { margin: 0; padding-left: 16px; display: grid; gap: 4px; font-size: var(--fs-sm); color: var(--ink-2); }
.privacy-note { margin: 0; font-size: var(--fs-sm); color: var(--ink-3); }

@media print {
  :global(body:has(.shared-plan-page)) {
    background: #fff !important;
    color: #000 !important;
  }
  :global(:has(> .frame .shared-plan-page) > :not(.frame)),
  :global(.frame:has(.shared-plan-page) > :not(.column)),
  :global(.column:has(.shared-plan-page) > :not(#main)) {
    display: none !important;
  }
  :global(.frame-app:has(.shared-plan-page)) {
    display: block !important;
    min-height: 0 !important;
  }
  :global(#main:has(.shared-plan-page)) {
    padding: 0 !important;
  }
  .no-print {
    display: none !important;
  }
  .shared-plan-page {
    max-width: none;
    gap: 12px;
    color: #000;
  }
  .details { display: block; }
  .detail { margin-top: 12px; }
  .card {
    box-shadow: none !important;
    border-color: #999 !important;
    background: #fff !important;
    color: #000 !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
</style>
