<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { REGULATION_URL } from '../shell/messages.js';
import { knownSegments, shownBadge, type AdvisorAnswer, type AdvisorCitation, type AdvisorPlanRef, type AdvisorSegment, type SegmentKind } from './api.js';
import { GUIDE_MESSAGES } from '../guides/messages.js';
import { ADVISOR_MESSAGES, englishClause } from './messages.js';
import QuotedPassage from './QuotedPassage.vue';

const props = defineProps<{ answer: AdvisorAnswer; sharing: boolean; planNames: ReadonlyMap<string, string> }>();
defineEmits<{ share: []; askAgain: [] }>();
const m = useMessages(ADVISOR_MESSAGES);
const guideM = useMessages(GUIDE_MESSAGES);

const locale = useLocale();
const citationLanguage = ({ label }: AdvisorCitation) => (locale.lang === 'en' && englishClause(label) ? 'en' : 'vi');

const shown = computed(() => knownSegments(props.answer));
const badge = computed(() => shownBadge(props.answer));
const planLabel = (plans: readonly AdvisorPlanRef[]) => plans.map((p) => props.planNames.get(p.planId) ?? m.value.planFallback(p.number)).join(', ');

const REGULATION_CLAUSES = 'qd-1175-2021/';
const sourceUrl = ({ id, pages: [page] }: AdvisorCitation): string | null =>
  id.startsWith(REGULATION_CLAUSES) ? `${REGULATION_URL}${page === undefined ? '' : `#page=${page}`}` : null;

interface Run {
  kind: SegmentKind;
  document: string | undefined;
  segments: AdvisorSegment[];
}

const runs = computed(() =>
  shown.value.reduce<Run[]>((all, segment) => {
    const last = all.at(-1);
    const document = segment.citation?.document;
    if (last?.kind === segment.kind && last.document === document) last.segments.push(segment);
    else all.push({ kind: segment.kind, document, segments: [segment] });
    return all;
  }, []),
);

const SOURCE_ICONS: Partial<Record<SegmentKind, IconName>> = { engine: 'shield', passage: 'book', guide: 'file', explanation: 'chat' };
function sourceLabel({ kind, document }: Run): string | undefined {
  const labels: Partial<Record<SegmentKind, string>> = {
    engine: m.value.engineLabel,
    passage: m.value.passageLabel(document),
    guide: m.value.guideLabel,
    explanation: m.value.explanationLabel,
  };
  return labels[kind];
}

const incomplete = computed(() => props.answer.outcome === 'partial' || props.answer.outcome === 'replaced');
const has = (kind: SegmentKind) => shown.value.some((segment) => segment.kind === kind);
const outcomeLine = computed(() => {
  const allShown = shown.value.length === props.answer.segments.length;
  if (!incomplete.value && allShown) return null;
  if (!shown.value.length) return m.value.noCheckedAnswer;
  if (!incomplete.value) return m.value.partial;
  if (has('engine')) return m.value.partial;
  if (has('passage')) return m.value.closestRule;
  return props.answer.outcome === 'replaced' ? m.value.noCheckedAnswer : m.value.partial;
});
</script>

<template>
  <div class="card answer" data-test="answer" :data-outcome="answer.outcome">
    <p v-if="outcomeLine" class="outcome" data-test="partial"><Icon name="info" size="sm" />{{ outcomeLine }}</p>
    <section v-for="(run, i) in runs" :key="i" :class="['run', run.kind]" :data-test="`run-${run.kind}`">
      <h3 v-if="sourceLabel(run)" class="source"><Icon v-if="SOURCE_ICONS[run.kind]" :name="SOURCE_ICONS[run.kind]!" size="sm" />{{ sourceLabel(run) }}</h3>
      <ul v-if="run.kind === 'engine'" class="box facts">
        <li v-for="(s, j) in run.segments" :key="j"><b v-if="s.plans?.length" class="plans" data-test="fact-plans">{{ planLabel(s.plans) }}</b>{{ s.text }}</li>
      </ul>
      <ul v-else-if="run.kind === 'guide'" class="guides">
        <li v-for="(s, j) in run.segments" :key="j">
          <RouterLink v-if="s.guide" class="link" :to="{ name: 'guide', params: { id: s.guide.id } }" data-test="guide-link">{{ s.text }}</RouterLink>
          <template v-else>{{ s.text }}</template>
          <span v-if="s.guide?.outOfDate" class="chip warn" data-test="guide-out-of-date">{{ guideM.outOfDateChip }}</span>
        </li>
      </ul>
      <template v-else-if="run.kind === 'passage'">
        <figure v-for="(s, j) in run.segments" :key="j" class="box quote">
          <QuotedPassage :text="s.text" />
          <figcaption v-if="s.citation">
            <a v-if="sourceUrl(s.citation)" class="link" :href="sourceUrl(s.citation)!" target="_blank" rel="noopener" data-test="citation"><cite :lang="citationLanguage(s.citation)">{{ m.citation(s.citation) }}</cite><Icon name="external" size="sm" /></a>
            <cite v-else :lang="citationLanguage(s.citation)" data-test="citation">{{ m.citation(s.citation) }}</cite>
          </figcaption>
        </figure>
      </template>
      <template v-else>
        <p v-for="(s, j) in run.segments" :key="j">{{ s.text }}</p>
      </template>
    </section>
    <p v-if="incomplete">
      <button class="btn sm" type="button" :disabled="sharing" data-test="ask-again-incomplete" @click="$emit('askAgain')"><Icon name="refresh" size="sm" />{{ m.askAgain }}</button>
    </p>
    <p v-if="answer.outcome === 'needs_consent'">
      <button class="btn sm primary" type="button" :disabled="sharing" data-test="share-from-answer" @click="$emit('share')">{{ m.shareRecord }}</button>
    </p>
    <p v-if="badge" class="badge" data-test="badge"><Icon name="info" size="sm" />{{ badge }}</p>
  </div>
</template>

<style scoped>
.answer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.run { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.source { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); color: var(--ink-3); }
.run p, .facts li { max-width: 76ch; overflow-wrap: anywhere; }

.facts { margin: 0; list-style: none; display: grid; gap: 8px; font-weight: 500; }
.facts .plans { margin-right: 6px; }
.guides { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.guides .chip { margin-left: 8px; vertical-align: middle; }

.quote { margin: 0; }
@media (max-width: 620px) { .quote { padding-inline: 8px; } }
figcaption { margin-top: 8px; font-size: var(--fs-sm); font-weight: 600; }
figcaption .link { display: inline-flex; align-items: center; gap: 6px; }
cite { font-style: normal; }

.notice { color: var(--ink-2); }
.outcome { display: flex; align-items: flex-start; gap: 8px; font-weight: 600; }
.outcome .icon { flex: none; margin-top: 4px; color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.badge { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); color: var(--ink-3); }
.badge .icon { margin-top: 2px; }
</style>
