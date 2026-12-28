<script lang="ts">
const openClause = ref<string | null>(null);
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue';
import { RouterLink } from 'vue-router';
import { vBusy } from '../components/busy.js';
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

const card = useId();
const clauseKey = (run: number, index: number) => `${card}-${run}-${index}`;
let opener: HTMLElement | null = null;
async function toggleClause(key: string, event: Event): Promise<void> {
  if (openClause.value === key) return closeClause();
  opener = event.currentTarget as HTMLElement;
  openClause.value = key;
  await nextTick();
  document.getElementById(`${key}-close`)?.focus({ preventScroll: true });
}
function closeClause(): void {
  openClause.value = null;
  opener?.focus({ preventScroll: true });
}
onBeforeUnmount(() => {
  if (openClause.value?.startsWith(`${card}-`)) openClause.value = null;
});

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
  <div class="reply-card">
    <p v-if="answer.outcome === 'answered' && !outcomeLine" class="status"><Icon name="check" size="sm" />{{ m.answerChecked }}</p>
    <div class="answer" data-test="answer" :data-outcome="answer.outcome">
    <p v-if="outcomeLine" class="outcome" data-test="partial"><Icon name="info" size="sm" />{{ outcomeLine }}</p>
    <section v-for="(run, i) in runs" :key="i" :class="['run', run.kind]" :data-test="`run-${run.kind}`">
      <h3 v-if="sourceLabel(run)" class="icon-label source"><Icon v-if="SOURCE_ICONS[run.kind]" :name="SOURCE_ICONS[run.kind]!" size="sm" />{{ sourceLabel(run) }}</h3>
      <ul v-if="run.kind === 'engine'" class="facts">
        <li v-for="(s, j) in run.segments" :key="j">
          <span class="fact-icon"><Icon name="shield" size="sm" /></span>
          <span><b v-if="s.plans?.length" class="plans" data-test="fact-plans">{{ planLabel(s.plans) }}</b>{{ s.text }}</span>
        </li>
      </ul>
      <ul v-else-if="run.kind === 'guide'" class="guides">
        <li v-for="(s, j) in run.segments" :key="j">
          <RouterLink v-if="s.guide" class="link" :to="{ name: 'guide', params: { id: s.guide.id } }" data-test="guide-link">{{ s.text }}</RouterLink>
          <template v-else>{{ s.text }}</template>
          <span v-if="s.guide?.outOfDate" class="chip warn" data-test="guide-out-of-date">{{ guideM.outOfDateChip }}</span>
        </li>
      </ul>
      <template v-else-if="run.kind === 'passage'">
        <div class="chips">
          <button v-for="(s, j) in run.segments" :key="j" class="source-chip" type="button" :aria-expanded="openClause === clauseKey(i, j)" :aria-controls="clauseKey(i, j)" data-test="source" @click="toggleClause(clauseKey(i, j), $event)" @keydown.esc="closeClause">
            <Icon name="book" size="sm" /><span :lang="s.citation ? citationLanguage(s.citation) : undefined">{{ s.citation ? m.citation(s.citation) : m.quotedClause }}</span>
          </button>
        </div>
        <aside v-for="(s, j) in run.segments" v-show="openClause === clauseKey(i, j)" :id="clauseKey(i, j)" :key="j" class="clause" :aria-label="m.quotedClause" data-test="clause" @keydown.esc="closeClause">
          <div class="clause-head">
            <h4>{{ m.quotedClause }}</h4>
            <button :id="`${clauseKey(i, j)}-close`" class="btn sm ghost icon-only" type="button" :aria-label="m.closeClause" data-test="clause-close" @click="closeClause"><Icon name="x" size="sm" /></button>
          </div>
          <figure class="quote">
            <QuotedPassage :text="s.text" />
            <figcaption v-if="s.citation">
              <a v-if="sourceUrl(s.citation)" class="link" :href="sourceUrl(s.citation)!" target="_blank" rel="noopener" data-test="citation"><cite :lang="citationLanguage(s.citation)">{{ m.citation(s.citation) }}</cite><Icon name="external" size="sm" /></a>
              <cite v-else :lang="citationLanguage(s.citation)" data-test="citation">{{ m.citation(s.citation) }}</cite>
            </figcaption>
          </figure>
        </aside>
      </template>
      <template v-else>
        <p v-for="(s, j) in run.segments" :key="j">{{ s.text }}</p>
      </template>
    </section>
    <p v-if="incomplete">
      <button class="btn sm" type="button" v-busy="sharing" data-test="ask-again-incomplete" @click="$emit('askAgain')"><Icon name="refresh" size="sm" />{{ m.askAgain }}</button>
    </p>
    <p v-if="answer.outcome === 'needs_consent'">
      <button class="btn sm primary" type="button" v-busy="sharing" data-test="share-from-answer" @click="$emit('share')">{{ m.shareRecord }}</button>
    </p>
    <p v-if="badge" class="badge" data-test="badge"><Icon name="info" size="sm" />{{ badge }}</p>
    </div>
  </div>
</template>

<style scoped>
.reply-card { --ai: #fff4e8; --ai-line: #f5d9b8; --ai-ink: #7a4510; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-width: 0; }
@media screen { :root[data-theme='dark'] .reply-card { --ai: #2a1f14; --ai-line: #4d3620; --ai-ink: #f3c797; } }
.status { display: flex; align-items: center; gap: 7px; font-size: var(--fs-sm); color: var(--ink-2); }
.status .icon { color: var(--ok); }
.answer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 18px 20px; background: var(--ai); border: 1px solid var(--ai-line); border-radius: var(--r); }
.run { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.source { font-size: var(--fs-sm); color: var(--ai-ink); }
.run p, .facts li { max-width: 76ch; overflow-wrap: anywhere; }

.facts { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; font-weight: 600; }
.facts li { display: flex; gap: 10px; align-items: center; padding: 12px; border-radius: var(--r-sm); background: color-mix(in oklab, var(--ok) 12%, var(--surface)); color: var(--ink); }
.fact-icon { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-sm); background: var(--surface); color: var(--ok); }
.facts .plans { margin-right: 6px; }
.guides { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.guides .link { color: color-mix(in oklab, var(--info) 60%, var(--ink)); }
.guides .chip { margin-left: 8px; vertical-align: middle; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.source-chip {
  display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 4px 12px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm);
  background: var(--surface); color: var(--ink); font: inherit; font-size: var(--fs-sm); font-weight: 600; text-align: left; cursor: pointer;
}
.source-chip[aria-expanded='true'] { border-color: var(--acc); box-shadow: inset 0 0 0 1px var(--acc); }
@media (hover: hover) { .source-chip:hover { border-color: var(--acc); } }
.clause {
  position: fixed; z-index: 60; top: 0; right: 0; bottom: 0; display: flex; flex-direction: column; gap: 12px; width: min(420px, 100vw); padding: 20px;
  overflow-y: auto; overscroll-behavior: contain; background: var(--surface-2); border-left: 1px solid var(--line); box-shadow: var(--shadow-lg);
  animation: page-fade-in var(--dur-small) var(--ease-out);
}
.clause-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.quote { margin: 0; min-width: 0; }
@media (max-width: 620px) {
  .answer { padding: 14px; }
  .source-chip { min-height: 48px; }
  .clause { top: auto; left: 0; width: auto; max-height: 70dvh; bottom: var(--tabbar-reserve, 0px); padding: 16px 8px; border-left: 0; border-top: 1px solid var(--line); border-radius: var(--r-lg) var(--r-lg) 0 0; }
}
figcaption { margin-top: 8px; font-size: var(--fs-sm); font-weight: 600; }
figcaption .link { display: inline-flex; align-items: center; gap: 6px; }
cite { font-style: normal; }

.outcome { display: flex; align-items: flex-start; gap: 8px; font-weight: 600; }
.outcome .icon { flex: none; margin-top: 4px; color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.badge { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); color: var(--ink-2); }
.badge .icon { margin-top: 2px; }
</style>
